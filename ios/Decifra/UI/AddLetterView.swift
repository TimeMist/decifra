import DecifraCore
import SwiftUI

struct AddLetterView: View {
  @Environment(AppModel.self) private var app
  @Binding var path: [Screen]
  let sample: String?

  enum Stage {
    case pick
    case loading
    case edit([String])
    case review(pages: [String], redaction: Redaction, reason: String, notice: String? = nil)
    case processing(step: Int, local: Bool)
    case error(String)
  }
  @State private var stage = Stage.pick
  /// The pack this letter is read with: a sample's own, else where the user lives. Set when the pages arrive.
  @State private var country: String?
  private var pack: String { country ?? Copy.sampleCountry(sample) ?? app.country }

  static let stepsLocal = ["Reading on this device", "Explaining on this device"]
  static let stepsCloud = ["Removing your details", "Explaining in the cloud", "Putting your details back"]

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) { content }.padding()
    }
    .background(Color.ground)
    .navigationTitle("Add a letter")
    .navigationBarTitleDisplayMode(.inline)
    .task {
      guard let sample, case .pick = stage else { return }
      stage = .loading
      let pages = await PDFText.readPages(from: CaptureMenu.sampleURL(sample), language: Jurisdiction.forID(pack).ocr.vision)
      stage = pages.isEmpty ? .error("That sample letter is missing.") : .edit(pages)
    }
  }

  @ViewBuilder private var content: some View {
    switch stage {
    case .pick:
      Text("Scan each page, choose photos, or open the PDF you downloaded. The text is read on this iPhone.")
        .foregroundStyle(.secondary)
      CaptureMenu(language: Jurisdiction.forID(pack).ocr.vision) { pages, sampleCountry in country = sampleCountry; stage = .edit(pages) }
    case .loading:
      Decoding(title: "Reading your letter", steps: ["Reading the text on this iPhone"], step: 0)
    case let .edit(pages):
      EditPages(pages: pages) { edited in Task { await decide(edited) } }
    case let .review(pages, redaction, reason, notice):
      ReviewGateView(
        redaction: Binding(get: { redaction }, set: { stage = .review(pages: pages, redaction: $0, reason: reason, notice: notice) }),
        reason: reason,
        notice: notice,
        onSend: { Task { await run(pages, redaction, RouteDecision(route: .cloudRedacted, reason: reason)) } },
        onCancel: { stage = .edit(pages) })
    case let .processing(step, local):
      Decoding(title: "Decoding your letter", steps: local ? Self.stepsLocal : Self.stepsCloud, step: step)
    case let .error(message):
      Text(message).fontWeight(.semibold).foregroundStyle(Color.ink)
        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 10).fill(Color.urgent.opacity(0.12)))
      Button("Start again") { stage = .pick }.buttonStyle(.bordered)
    }
  }

  /// Route the letter: on device straight away, otherwise (or if the device fails) through the review gate.
  private func decide(_ pages: [String]) async {
    let text = Pages.join(pages)
    let redaction = Redactor.redact(text, rules: app.brain(pack).redaction)
    let language = AppleModel.language(of: text)
    let state = app.appleState(language: language)
    let decision = Router.routeRead(language: language, tokens: app.service(pack).readTokens(text),
                                    appleModel: state, rules: app.brain(pack).routing)
    if decision.route == .local {
      await run(pages, redaction, decision)
    } else {
      await gate(pages, redaction, reason: decision.reason, appleReady: state == .ready)
    }
  }

  private func gate(_ pages: [String], _ redaction: Redaction, reason: String, appleReady: Bool) async {
    stage = .processing(step: 0, local: false)
    let checked = appleReady ? await app.service(pack).extraNamePass(redaction) : redaction
    stage = .review(pages: pages, redaction: checked, reason: reason)
  }

  private func run(_ pages: [String], _ redaction: Redaction, _ decision: RouteDecision) async {
    let local = decision.route == .local
    stage = .processing(step: local ? 0 : 1, local: local)
    let text = Pages.join(pages)
    let id = UUID()
    switch await app.service(pack).read(text: text, redaction: redaction, decision: decision, letterId: id) {
    case let .done(caseFile, red, source, receipt):
      if !local { stage = .processing(step: 2, local: false) }
      let title = caseFile.summary.components(separatedBy: ". ").first.map { $0.hasSuffix(".") ? $0 : $0 + "." } ?? "Letter"
      let letter = Letter(id: id, createdAt: Date(), title: title, pages: pages, originalText: text, redaction: red,
                          caseFile: caseFile, caseSource: source, receivedOn: nil, doneSteps: [], qa: [], country: pack)
      do {
        if let receipt { try app.store.addReceipt(receipt) } // what left the device is recorded even if saving fails
        try app.store.save(letter)
        path = [.letter(id)]
      } catch {
        stage = .error("The letter couldn't be saved on this iPhone: \(error.localizedDescription). Try again.")
      }
    case let .needsReview(reason, receipt):
      if local {
        // Never falls back silently: the user sees exactly what would be sent first.
        await gate(pages, redaction, reason: reason, appleReady: false)
      } else {
        if let receipt { try? app.store.addReceipt(receipt) }
        // Keep the scan and the user's corrections: back to the gate with what went wrong.
        stage = .review(pages: pages, redaction: redaction, reason: decision.reason, notice: reason)
      }
    }
  }
}

private struct EditPages: View {
  @State var pages: [String]
  let onContinue: ([String]) -> Void

  var body: some View {
    Text("Check the text").font(.display(.title2)).accessibilityAddTraits(.isHeader)
    Text("Fix anything the camera misread, especially numbers and dates.").foregroundStyle(.secondary)
    ForEach(pages.indices, id: \.self) { i in
      VStack(alignment: .leading) {
        Text("Page \(i + 1)").font(.headline)
        TextEditor(text: $pages[i])
          .font(.doc(.body))
          .foregroundStyle(Color.ink)
          .frame(minHeight: 260)
          .scrollContentBackground(.hidden)
          .paper(10)
          .accessibilityLabel("Page \(i + 1) text")
      }
    }
    Button { onContinue(pages) } label: { Text("Continue").font(.headline).frame(maxWidth: .infinity, minHeight: 48) }
      .buttonStyle(.borderedProminent).tint(Color.action)
  }
}

struct ReviewGateView: View {
  @Binding var redaction: Redaction
  let reason: String
  var notice: String? = nil
  var purpose = "this letter is explained in the cloud"
  var sendLabel = "Send redacted letter"
  let onSend: () -> Void
  let onCancel: () -> Void
  @State private var phrase = ""

  var body: some View {
    let count = redaction.map.count
    Text("Check what leaves your device").font(.display(.title2)).accessibilityAddTraits(.isHeader)
    if let notice { Label(notice, systemImage: "exclamationmark.triangle").foregroundStyle(Color.urgent) }
    Text("\(reason), so \(purpose). This is exactly what will be sent: \(count) personal \(count == 1 ? "detail is" : "details are") replaced by blue seals and stay on this iPhone.")
      .foregroundStyle(.secondary)
    // What was sealed, by kind, so the user can check nothing personal slipped through.
    let kinds = Dictionary(grouping: redaction.map.keys.compactMap { $0.split(separator: "_").first.map { String($0.dropFirst()) } }, by: { $0 }).mapValues(\.count)
    if !kinds.isEmpty {
      LazyVGrid(columns: [GridItem(.adaptive(minimum: 130), alignment: .leading)], alignment: .leading, spacing: 8) {
        ForEach(kinds.keys.sorted(), id: \.self) { k in
          HStack(spacing: 4) {
            Label(Copy.kindLabel[k] ?? k, systemImage: "lock.fill").font(.footnote.weight(.semibold)).foregroundStyle(Color.sealInk)
              .padding(.horizontal, 10).padding(.vertical, 4).background(Capsule().fill(Color.seal))
            if let n = kinds[k], n > 1 { Text("×\(n)").font(.footnote.weight(.semibold)).foregroundStyle(.secondary) }
          }
          .accessibilityElement(children: .combine)
        }
      }
      .accessibilityLabel("Sealed on this iPhone")
    }
    if !redaction.map.keys.contains(where: { $0.hasPrefix("[NAME_") }) {
      Label(Copy.noName, systemImage: "exclamationmark.triangle").foregroundStyle(Color.soon)
    }
    Text("See something personal that isn't sealed? Tap the word to hide it.").font(.footnote).foregroundStyle(.secondary)
    SealedText(text: redaction.redacted) { hide($0) }
    HStack {
      TextField("Hide a word or phrase", text: $phrase, prompt: Text("e.g. your employer's name"))
        .textFieldStyle(.roundedBorder)
        .onSubmit { hide(phrase); phrase = "" }
      Button("Hide") { hide(phrase); phrase = "" }.buttonStyle(.bordered).frame(minHeight: 44)
    }
    Button(action: onSend) { Label(sendLabel, systemImage: "lock.icloud").font(.headline).frame(maxWidth: .infinity, minHeight: 48) }
      .buttonStyle(.borderedProminent).tint(Color.action)
    Button("Cancel", action: onCancel).frame(maxWidth: .infinity, minHeight: 44)
  }

  private func hide(_ p: String) {
    if !p.trimmingCharacters(in: .whitespaces).isEmpty { redaction = Redactor.addCustom(redaction, phrase: p) }
  }
}

/// The signature moment: a sheet read line by line and sealed as details are found, beside the steps as they happen.
struct Decoding: View {
  let title: String
  let steps: [String]
  let step: Int
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var sweep = false

  var body: some View {
    HStack(alignment: .center, spacing: 20) {
      ZStack(alignment: .topLeading) {
        VStack(alignment: .leading, spacing: 10) {
          ForEach([0.92, 0.78, 0.86, 0.6, 0.88, 0.72, 0.4], id: \.self) { w in
            Capsule().fill(Color.ink.opacity(0.16)).frame(width: 76 * w, height: 5)
          }
        }
        .padding(.horizontal, 12).padding(.vertical, 16)
        Capsule().fill(Color.seal).frame(width: 30, height: 11).offset(x: 12, y: 31)
          .opacity(reduceMotion || sweep ? 1 : 0)
        Capsule().fill(Color.seal).frame(width: 30, height: 11).offset(x: 40, y: 76)
          .opacity(reduceMotion || sweep ? 1 : 0)
        if !reduceMotion {
          RoundedRectangle(cornerRadius: 3).fill(Color.mark.opacity(0.55)).frame(height: 12).padding(.horizontal, 8)
            .offset(y: sweep ? 120 : 10)
        }
      }
      .frame(width: 100, height: 132, alignment: .topLeading)
      .clipped()
      .paper(0)
      .rotationEffect(.degrees(-2))
      .accessibilityHidden(true)
      .onAppear { withAnimation(.easeInOut(duration: 1.6).repeatForever(autoreverses: false)) { sweep = true } }

      VStack(alignment: .leading, spacing: 12) {
        Text(title).font(.display(.title3)).accessibilityAddTraits(.isHeader)
        ForEach(Array(steps.enumerated()), id: \.offset) { i, s in
          Label {
            Text(s).fontWeight(i == step ? .semibold : .regular).foregroundStyle(i <= step ? Color.ink : .secondary)
          } icon: {
            Image(systemName: i < step ? "checkmark.circle.fill" : i == step ? "circle.dotted" : "circle")
              .foregroundStyle(i <= step ? Color.seal : .secondary)
              .symbolEffect(.pulse, isActive: i == step && !reduceMotion)
          }
        }
      }
      .accessibilityElement(children: .combine)
    }
    .padding(.top, 8)
  }
}
