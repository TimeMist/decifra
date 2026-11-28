#if DEBUG
  import DecifraCore
  import SwiftUI

  /// Debug-only checks for iOS plan Task 6 (long-press the title). Logs "FBCHECK|key|value" lines too.
  struct FirebaseCheckView: View {
    @State private var lines: [String] = []

    var body: some View {
      ScrollView { Text(lines.joined(separator: "\n")).font(.caption.monospaced()).frame(maxWidth: .infinity, alignment: .leading).padding() }
        .task { await run() }
    }

    func log(_ k: String, _ v: String) {
      let line = "FBCHECK|\(k)|\(v.replacingOccurrences(of: "\n", with: "⏎"))"
      print(line)
      lines.append(line)
    }

    func run() async {
      let brain = Brain.parse(values: await BrainLoader.load(), defaults: .bundled)
      log("brain.cloudModel", brain.cloudModel)
      log("brain.appleMax", "\(brain.routing.appleOnDeviceMaxTokens)")
      let url = Bundle.main.url(forResource: "financas-coima", withExtension: "txt")!
      let text = try! String(contentsOf: url, encoding: .utf8).components(separatedBy: "--- PII ---")[0]
      let lang = AppleModel.language(of: text)
      log("language", lang)
      log("appleState", "\(AppleModel.state(language: lang))")
      let svc = LetterService(model: FirebaseModelClient(cloudModel: brain.cloudModel), brain: brain)
      let red = Redactor.redact(text, rules: brain.redaction)
      for route in [Route.local, .cloudRedacted] {
        let start = Date()
        switch await svc.read(text: text, redaction: red, decision: RouteDecision(route: route, reason: "debug")) {
        case let .done(cf, _, source, receipt):
          log("\(route).source", "\(source)")
          log("\(route).ms", "\(Int(Date().timeIntervalSince(start) * 1000))")
          log("\(route).deadline", "\(String(describing: cf.deadline))")
          log("\(route).amount", "\(String(describing: cf.amount))")
          log("\(route).summary", cf.summary)
          log("\(route).receipt", receipt.map { "\($0.sentText.prefix(120))…" } ?? "none")
        case let .needsReview(reason, _):
          log("\(route).needsReview", reason)
        }
      }
      // Reply drafting through the real cloud model (JSON asked for in the prompt).
      if case let .done(cf, red2, _, _) = await svc.read(text: text, redaction: red, decision: RouteDecision(route: .cloudRedacted, reason: "debug")) {
        let letter = Letter(id: UUID(), createdAt: Date(), title: "t", pages: [text], originalText: text, redaction: red2, caseFile: cf,
                            caseSource: .inCloud, receivedOn: nil, doneSteps: [], qa: [])
        let t0 = Date()
        do {
          let draft = try await svc.draftReply(svc.buildReplyPrompt(.moreTime, note: "I was abroad until 2 December.", letter: letter), letterId: letter.id)
          log("reply.ms", "\(Int(Date().timeIntervalSince(t0) * 1000))")
          log("reply.pt", String(draft.portuguese.prefix(400)))
          log("reply.en", String(draft.english.prefix(200)))
        } catch {
          log("reply.error", "\(error)")
        }
      }
      // Raw calls, to see errors and pre-validation fields.
      let client = FirebaseModelClient(cloudModel: brain.cloudModel)
      for (route, letterText) in [(Route.local, text), (.cloudRedacted, red.redacted)] {
        let prompt = brain.prompts.readLetter.replacingOccurrences(of: "{{letter}}", with: letterText)
        do {
          let out = try await client.readCaseFile(prompt, route: route)
          log("\(route).raw", String(out.text.prefix(900)))
        } catch {
          log("\(route).error", "\(type(of: error)): \(error)")
        }
      }
      // Capture timing: Vision OCR on the scanned sample page, PDF text layer, and OCR of a rendered PDF page.
      let png = Bundle.main.url(forResource: "financas-coima-p1", withExtension: "png")!
      let img = UIImage(contentsOfFile: png.path)!.cgImage!
      var t = Date()
      let ocr = (try? await OCR.text(from: img)) ?? ""
      log("ocr.ms", "\(Int(Date().timeIntervalSince(t) * 1000))")
      log("ocr.exact", "nif=\(ocr.contains("123456780")) days=\(ocr.contains("dias úteis")) amount=\(ocr.contains("150,00"))")
      let pdf = Bundle.main.url(forResource: "aima-convocatoria", withExtension: "pdf")!
      t = Date()
      log("pdf.pages", "\(PDFText.pages(from: pdf).count) in \(Int(Date().timeIntervalSince(t) * 1000)) ms")
      t = Date()
      let rendered = (try? await OCR.text(from: PDFText.pageImage(from: pdf, page: 0)!)) ?? ""
      log("pdfOcr.ms", "\(Int(Date().timeIntervalSince(t) * 1000)) process=\(rendered.contains("AIMA-2026/0458812")) date=\(rendered.contains("9 de dezembro de 2026"))")
      let entry = await Catalogue.entry(agency: "financas", letterType: "coima")
      log("catalogue", entry.map { "\($0.title) · \($0.officialUrl)" } ?? "nil")
      log("done", "true")
    }
  }
#endif
