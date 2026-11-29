import DecifraCore
import SwiftUI

struct LetterView: View {
  @Environment(AppModel.self) private var app
  @Binding var path: [Screen]
  let id: UUID
  @State private var catalogue: CatalogueEntry?
  @State private var confirmDelete = false

  var body: some View {
    if let letter = app.store.letter(id) {
      content(letter)
    } else {
      ContentUnavailableView("This letter isn't on this iPhone", systemImage: "envelope.badge.shield.half.filled")
    }
  }

  private func update(_ letter: Letter) { try? app.store.save(letter) }

  @ViewBuilder private func badgeAndLink(_ letter: Letter) -> some View {
    RouteBadge(source: letter.caseSource)
    if let catalogue, let url = URL(string: catalogue.officialUrl) {
      Link("\(catalogue.title): official site", destination: url).font(.footnote).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
    }
  }

  /// "12 working days left · Due ~17 Dec 2026", the web's summary-strip wording.
  private func timeLeft(_ cf: CaseFile, _ letter: Letter) -> (String, estimate: Bool) {
    guard let d = cf.deadline else { return ("No deadline in the letter", false) }
    let holidays = Set(Jurisdiction.forID(letter.country).holidays)
    let due: (String, Bool)?
    switch d {
    case let .absolute(date, _): due = (date, false)
    case .relative: due = letter.receivedOn.flatMap { Deadlines.estimate(d, receivedOn: $0, holidays: holidays) }.map { ($0, true) }
    }
    guard let (date, estimate) = due else {
      if case let .relative(count, unit, from, _) = d { return ("\(count) \(unit == "business_days" ? "working days" : "days"), counted from \(from)", false) }
      return ("", false)
    }
    let working: Bool = { if case let .relative(_, unit, _, _) = d { return unit == "business_days" }; return false }()
    let n = working ? Deadlines.businessDaysLeft(date, today: Deadlines.today(), holidays: holidays) : Deadlines.daysLeft(date, today: Deadlines.today())
    let left = n < 0 ? "Deadline passed" : n == 0 ? "Due today" : "\(n) \(working ? "working " : "")day\(n == 1 ? "" : "s") left"
    return ("\(left) · Due \(estimate ? "~" : "")\(Copy.date(date))", estimate)
  }

  @ViewBuilder private func content(_ letter: Letter) -> some View {
    let raw = letter.caseFile
    let cf = Redactor.restore(raw, map: letter.redaction.map)
    let documents = (cf.documents + (catalogue?.typicalDocuments ?? [])).reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
    let (left, estimate) = timeLeft(cf, letter)
    ScrollView {
      VStack(alignment: .leading, spacing: 0) {
        // The summary strip: how worried, and by when.
        HStack(alignment: .center, spacing: 12) {
          StampView(urgency: cf.urgency, onDark: true)
          VStack(alignment: .leading, spacing: 4) {
            Text(Redactor.restore(letter.title, map: letter.redaction.map)).font(.display(.title3)).foregroundStyle(.white)
              .accessibilityAddTraits(.isHeader)
            (Text(left) + Text(estimate ? " (estimate)" : "").font(.caption)).font(.subheadline).foregroundStyle(Color.stripMuted)
          }
          Spacer(minLength: 0)
        }
        .padding(.horizontal, 12).padding(.vertical, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.strip)

        VStack(alignment: .leading, spacing: 24) {
          if cf.agency == "other" {
            Label("This doesn't look like an official letter from \(Jurisdiction.forID(letter.country).agenciesLabel).", systemImage: "questionmark.diamond").foregroundStyle(Color.soon)
          }

          if !cf.nextSteps.isEmpty {
            VStack(alignment: .leading, spacing: 4) {
              Text("What to do").font(.display(.title3)).accessibilityAddTraits(.isHeader)
              ForEach(Array(cf.nextSteps.enumerated()), id: \.offset) { i, step in
                if i > 0 { Divider() }
                Toggle(isOn: Binding(
                  get: { letter.doneSteps.contains(i) },
                  set: { on in var l = letter; l.doneSteps = on ? l.doneSteps + [i] : l.doneSteps.filter { $0 != i }; update(l) })) {
                  Text(step)
                }
                .toggleStyle(CheckboxStyle())
              }
            }
            .paper(18)
          }

          VStack(alignment: .leading, spacing: 12) {
            Text("Your letter").font(.display(.title3)).accessibilityAddTraits(.isHeader)
            Text("We hid your personal details before sending. Tap one to show it; it stays on this iPhone.").font(.footnote).foregroundStyle(.secondary)
            // Notes pinned along the top of the sheet: what the highlights mean.
            ViewThatFits(in: .horizontal) {
              HStack(alignment: .top, spacing: 10) { notes(cf, raw, letter, left: left) }
              VStack(alignment: .leading, spacing: 18) { notes(cf, raw, letter, left: left) }
            }
            .padding(.top, 14).padding(.horizontal, 4).zIndex(1)
            AnnotatedLetter(text: letter.redaction.redacted, map: letter.redaction.map, glossary: cf.glossary,
                            quotes: [raw.deadline?.quote, raw.amount?.sourceQuote].compactMap { $0 })
              .padding(.top, -10)
            ViewThatFits(in: .horizontal) {
              HStack { badgeAndLink(letter) }
              VStack(alignment: .leading, spacing: 8) { badgeAndLink(letter) }
            }
          }

          Block("What it means") {
            Text(cf.summary).font(.title3)
            Text(cf.explanation)
          }
          DeadlineCard(deadline: cf.deadline, unconfirmed: cf.unconfirmed?.contains("deadline") == true, receivedOn: letter.receivedOn, country: letter.country) { d in
            var l = letter; l.receivedOn = d; update(l)
          }
          Fact(title: "Amount") {
            Text(cf.amount.map { Copy.money($0.value, currency: $0.currency) } ?? (cf.unconfirmed?.contains("amount") == true ? Copy.unconfirmed : Copy.notFound))
              .font(.title3.bold())
            if let a = cf.amount { Quote(a.sourceQuote) }
          }
          if !documents.isEmpty {
            Block("What to bring or send") { ForEach(documents, id: \.self) { Label($0, systemImage: "doc.text") } }
          }
          OfficialLinksView(texts: [cf.summary, cf.explanation] + cf.nextSteps + documents + [letter.redaction.redacted], country: letter.country)
          if !cf.consequencesIfIgnored.isEmpty { Block("If you don't act") { Text(cf.consequencesIfIgnored) } }

          Button { path.append(.receipts(letter.id)) } label: { Label("What was sent online", systemImage: "list.bullet.rectangle").frame(minHeight: 44) }
          Text(Copy.disclaimer).font(.footnote).foregroundStyle(.secondary)
          Button("Delete this letter", role: .destructive) { confirmDelete = true }.frame(minHeight: 44)
        }
        .padding()
      }
    }
    .background(Color.ground)
    .safeAreaInset(edge: .bottom) {
      HStack(spacing: 12) {
        Button { path.append(.ask(letter.id)) } label: { Label("Ask about this letter", systemImage: "text.bubble").frame(maxWidth: .infinity, minHeight: 44) }
          .buttonStyle(.borderedProminent)
        Button { path.append(.reply(letter.id)) } label: { Label("Draft a reply", systemImage: "square.and.pencil").frame(maxWidth: .infinity, minHeight: 44) }
          .buttonStyle(.bordered)
      }
      .tint(Color.action)
      .labelStyle(.titleAndIcon)
      .padding(.horizontal).padding(.vertical, 10)
      .background(.bar)
    }
    .navigationTitle("Letter")
    .navigationBarTitleDisplayMode(.inline)
    .toolbarBackground(Color.strip, for: .navigationBar)
    .toolbarColorScheme(.dark, for: .navigationBar)
    .task(id: cf.letterType) { catalogue = await Catalogue.entry(agency: cf.agency, letterType: cf.letterType) }
    .confirmationDialog("Delete this letter? It's only saved on this iPhone, so this can't be undone.", isPresented: $confirmDelete, titleVisibility: .visible) {
      Button("Delete this letter", role: .destructive) { app.store.delete(letter.id); path = [] }
    }
  }

  @ViewBuilder private func notes(_ cf: CaseFile, _ raw: CaseFile, _ letter: Letter, left: String) -> some View {
    if let d = cf.deadline {
      NoteCard(title: "Deadline") {
        switch d {
        case let .absolute(date, _): Text("Due \(Copy.date(date))")
        case let .relative(count, unit, from, _):
          let span = "\(count) \(unit == "business_days" ? "working days" : "days")"
          if let r = letter.receivedOn, let e = Deadlines.estimate(d, receivedOn: r, holidays: Set(Jurisdiction.forID(letter.country).holidays)) {
            Text("\(span) → ~\(Copy.date(e))")
          } else { Text("\(span) from \(from)") }
        }
      }
      .rotationEffect(.degrees(-1.5))
    }
    if let a = cf.amount {
      NoteCard(title: "Amount") { Text(Copy.money(a.value, currency: a.currency)).font(.display(.title3)) }
        .rotationEffect(.degrees(1.2))
    }
  }
}

/// The letter as received, sealed where it was redacted, with the quoted deadline and amount highlighted. Tap a seal to see its value.
struct AnnotatedLetter: View {
  let text: String
  let map: [String: String]
  let glossary: [GlossaryEntry]
  let quotes: [String]
  @State private var shown: Set<String> = []
  @State private var open: GlossaryEntry?

  static let token = try! NSRegularExpression(pattern: #"\[([A-Z]+)_[0-9]+\]"#)
  // Scans and PDFs hard-wrap every line; rejoin a line that continues mid-sentence, as the web does.
  static let softWrap = try! NSRegularExpression(pattern: #"([^\n])\n(?=\p{Ll})"#)

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let open { Text("**\(open.term)**: \(open.meaning)").font(.callout).padding(10).background(RoundedRectangle(cornerRadius: 2).fill(Color.note)) }
      Text(attributed)
        .font(.doc(.callout))
        .lineSpacing(3)
        .foregroundStyle(Color.ink)
        .frame(maxWidth: .infinity, alignment: .leading)
        .environment(\.openURL, OpenURLAction { url in
          let s = url.absoluteString
          if s.hasPrefix("decifra-seal:"), let t = String(s.dropFirst(13)).removingPercentEncoding {
            if shown.contains(t) { shown.remove(t) } else { shown.insert(t) }
            return .handled
          }
          if s.hasPrefix("decifra-term:"), let i = Int(s.dropFirst(13)), glossary.indices.contains(i) { open = glossary[i]; return .handled }
          return .systemAction
        })
    }
    .paper(18)
  }

  private var attributed: AttributedString {
    let flat = Self.softWrap.stringByReplacingMatches(in: text, range: NSRange(text.startIndex..., in: text), withTemplate: "$1 ")
    let ns = flat as NSString
    var out = AttributedString()
    var at = 0
    for m in Self.token.matches(in: flat, range: NSRange(location: 0, length: ns.length)) {
      out += AttributedString(ns.substring(with: NSRange(location: at, length: m.range.location - at)))
      let token = ns.substring(with: m.range)
      let kind = ns.substring(with: m.range(at: 1))
      let open = shown.contains(token)
      var seal = AttributedString("\u{00A0}\(open ? (map[token] ?? token) : (Copy.kindLabel[kind] ?? token))\u{00A0}")
      seal.backgroundColor = open ? Color.seal.opacity(0.15) : .seal
      seal.foregroundColor = open ? Color.ink : .sealInk
      seal.font = .system(.callout).weight(.semibold)
      seal.link = URL(string: "decifra-seal:\(token.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "")")
      out += seal
      at = m.range.location + m.range.length
    }
    out += AttributedString(ns.substring(from: at))
    for q in quotes {
      let words = q.split(whereSeparator: \.isWhitespace).map { NSRegularExpression.escapedPattern(for: String($0)) }
      guard !words.isEmpty, let re = try? NSRegularExpression(pattern: words.joined(separator: "\\s+"), options: .caseInsensitive) else { continue }
      let plain = String(out.characters)
      if let m = re.firstMatch(in: plain, range: NSRange(plain.startIndex..., in: plain)), let r = Range(m.range, in: plain),
         let lo = AttributedString.Index(r.lowerBound, within: out), let hi = AttributedString.Index(r.upperBound, within: out) {
        out[lo..<hi].backgroundColor = .mark
      }
    }
    for (i, g) in glossary.enumerated().sorted(by: { $0.element.term.count > $1.element.term.count }) where !g.term.isEmpty {
      var from = out.startIndex
      while let r = out[from...].range(of: g.term, options: [.caseInsensitive]) {
        if out[r].link == nil { out[r].link = URL(string: "decifra-term:\(i)"); out[r].underlineStyle = .single; out[r].foregroundColor = Color.ink }
        from = r.upperBound
      }
    }
    return out
  }
}

struct Fact<Content: View>: View {
  let title: String
  @ViewBuilder let content: Content
  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(title).font(.headline)
      content
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding()
    .background(RoundedRectangle(cornerRadius: 12).fill(Color(.secondarySystemBackground)))
  }
}

struct Block<Content: View>: View {
  let title: String
  @ViewBuilder let content: Content
  init(_ title: String, @ViewBuilder content: () -> Content) { self.title = title; self.content = content() }
  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(title).font(.headline).accessibilityAddTraits(.isHeader)
      content
    }
  }
}

struct Quote: View {
  let text: String
  init(_ text: String) { self.text = text }
  var body: some View {
    Text("“\(text)”").font(.system(.callout, design: .serif).italic()).foregroundStyle(.secondary)
  }
}

struct CheckboxStyle: ToggleStyle {
  func makeBody(configuration: Configuration) -> some View {
    Button { configuration.isOn.toggle() } label: {
      HStack(alignment: .firstTextBaseline) {
        Image(systemName: configuration.isOn ? "checkmark.square.fill" : "square").foregroundStyle(Color.action)
        configuration.label.strikethrough(configuration.isOn).foregroundStyle(configuration.isOn ? .secondary : .primary)
      }
      .frame(minHeight: 44, alignment: .leading)
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(configuration.isOn ? [.isButton, .isSelected] : .isButton)
  }
}

struct DeadlineCard: View {
  static func date(_ iso: String) -> Date? {
    let p = iso.split(separator: "-").compactMap { Int($0) }
    return p.count == 3 ? Calendar.current.date(from: DateComponents(year: p[0], month: p[1], day: p[2])) : nil
  }

  let deadline: Deadline?
  var unconfirmed = false
  let receivedOn: String?
  let country: String?
  let onReceived: (String) -> Void
  @State private var picked = Date()

  var body: some View {
    Fact(title: "Deadline") {
      switch deadline {
      case nil:
        Text(unconfirmed ? Copy.unconfirmed : Copy.notFound).font(.title3.bold())
      case let .absolute(date, quote)?:
        Text(Copy.date(date)).font(.title3.bold())
        Text(Copy.left(date))
        Quote(quote)
      case let .relative(count, unit, from, quote)?:
        Text("\(count) \(unit == "business_days" ? "working days" : "days"), counted from \(from).")
        Quote(quote)
        if Deadlines.countsFromArrival(from) {
          if let receivedOn, let estimate = Deadlines.estimate(deadline!, receivedOn: receivedOn, holidays: Set(Jurisdiction.forID(country).holidays)) {
            Text(Copy.date(estimate)).font(.title3.bold())
            Text(unit == "business_days" ? Copy.workingLeft(estimate, holidays: Set(Jurisdiction.forID(country).holidays)) : Copy.left(estimate))
            Text(Copy.estimate).font(.footnote).foregroundStyle(.secondary)
          }
          if receivedOn == nil {
            Text("When did you receive this letter?")
            HStack(spacing: 16) {
              Button("I received it today") { onReceived(Deadlines.today()) }.buttonStyle(.bordered)
              Button("Pick the date") { onReceived(Deadlines.today()) }.buttonStyle(.borderless)
            }
            .frame(minHeight: 44)
          } else {
            DatePicker("When did you receive this letter?", selection: $picked, in: ...Date(), displayedComponents: .date)
              .onChange(of: picked) { _, d in onReceived(Deadlines.today(d)) }
              .onAppear { if let r = receivedOn, let d = Self.date(r) { picked = d } }
          }
        } else {
          Text("This doesn't count from when the letter arrived, so no date is estimated: check the date it counts from.")
            .font(.footnote).foregroundStyle(.secondary)
        }
      }
    }
  }
}

extension Deadline {
  /// The letter's own words for this deadline, whichever kind it is.
  var quote: String {
    switch self {
    case let .absolute(_, q), let .relative(_, _, _, q): q
    }
  }
}
