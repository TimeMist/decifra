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

  @ViewBuilder private func content(_ letter: Letter) -> some View {
    let cf = Redactor.restore(letter.caseFile, map: letter.redaction.map)
    let documents = (cf.documents + (catalogue?.typicalDocuments ?? [])).reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
    ScrollView {
      VStack(alignment: .leading, spacing: 20) {
        Text(Copy.urgency[cf.urgency] ?? "")
          .font(.subheadline.weight(.bold))
          .foregroundStyle(cf.urgency == "act_now" ? Color.urgent : cf.urgency == "soon" ? Color.soon : .secondary)
        Text(cf.summary).font(.title2.bold())
        if cf.agency == "other" {
          Label("This doesn't look like an official letter from \(Jurisdiction.forID(letter.country).agenciesLabel).", systemImage: "questionmark.diamond").foregroundStyle(Color.soon)
        }
        // Side by side when it fits; stacked at large text sizes.
        ViewThatFits(in: .horizontal) {
          HStack { badgeAndLink(letter) }
          VStack(alignment: .leading, spacing: 8) { badgeAndLink(letter) }
        }

        DeadlineCard(deadline: cf.deadline, unconfirmed: cf.unconfirmed?.contains("deadline") == true, receivedOn: letter.receivedOn, country: letter.country) { d in
          var l = letter; l.receivedOn = d; update(l)
        }
        Fact(title: "Amount") {
          Text(cf.amount.map { Copy.money($0.value, currency: $0.currency) } ?? (cf.unconfirmed?.contains("amount") == true ? Copy.unconfirmed : Copy.notFound))
            .font(.title3.bold())
          if let a = cf.amount { Quote(a.sourceQuote) }
        }

        Block("What it means") { Text(cf.explanation) }
        if !cf.nextSteps.isEmpty {
          Block("What to do") {
            ForEach(Array(cf.nextSteps.enumerated()), id: \.offset) { i, step in
              Toggle(isOn: Binding(
                get: { letter.doneSteps.contains(i) },
                set: { on in var l = letter; l.doneSteps = on ? l.doneSteps + [i] : l.doneSteps.filter { $0 != i }; update(l) })) {
                Text(step)
              }
              .toggleStyle(CheckboxStyle())
            }
          }
        }
        if !documents.isEmpty {
          Block("What to bring or send") { ForEach(documents, id: \.self) { Label($0, systemImage: "doc.text") } }
        }
        if !cf.consequencesIfIgnored.isEmpty { Block("If you don't act") { Text(cf.consequencesIfIgnored) } }

        VStack(spacing: 8) {
          Button { path.append(.ask(letter.id)) } label: { Text("Ask about this letter").frame(maxWidth: .infinity, minHeight: 44) }
            .buttonStyle(.borderedProminent)
          Button { path.append(.reply(letter.id)) } label: { Text("Draft a reply").frame(maxWidth: .infinity, minHeight: 44) }
            .buttonStyle(.bordered)
          Button { path.append(.receipts(letter.id)) } label: { Text("What left your device").frame(maxWidth: .infinity, minHeight: 44) }
            .buttonStyle(.bordered)
        }

        OriginalText(text: letter.originalText, glossary: cf.glossary)

        Text(Copy.disclaimer).font(.footnote).foregroundStyle(.secondary)
        Button("Delete this letter", role: .destructive) { confirmDelete = true }.frame(minHeight: 44)
      }
      .padding()
    }
    .navigationTitle("Letter")
    .navigationBarTitleDisplayMode(.inline)
    .task(id: cf.letterType) { catalogue = await Catalogue.entry(agency: cf.agency, letterType: cf.letterType) }
    .confirmationDialog("Delete this letter from this iPhone? This can't be undone.", isPresented: $confirmDelete, titleVisibility: .visible) {
      Button("Delete this letter", role: .destructive) { app.store.delete(letter.id); path = [] }
    }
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
        Image(systemName: configuration.isOn ? "checkmark.square.fill" : "square").foregroundStyle(Color.seal)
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
            Text(Copy.left(estimate))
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

/// The original letter (it never leaves the device), with glossary terms you can tap.
struct OriginalText: View {
  let text: String
  let glossary: [GlossaryEntry]
  @State private var open: GlossaryEntry?

  var body: some View {
    Block("The original letter") {
      if let open { Text("**\(open.term)**: \(open.meaning)").padding(.vertical, 4) }
      Text(attributed)
        .font(.system(.body, design: .serif))
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding()
        .background(RoundedRectangle(cornerRadius: 12).fill(Color(.secondarySystemBackground)))
        .environment(\.openURL, OpenURLAction { url in
          guard url.scheme == "decifra-term", let i = Int(url.absoluteString.dropFirst("decifra-term:".count)), glossary.indices.contains(i) else {
            return .systemAction
          }
          open = glossary[i]
          return .handled
        })
    }
  }

  private var attributed: AttributedString {
    var s = AttributedString(text)
    // Longest terms first, so "declaração em falta" wins over "declaração".
    for (i, g) in glossary.enumerated().sorted(by: { $0.element.term.count > $1.element.term.count }) where !g.term.isEmpty {
      var from = s.startIndex
      while let r = s[from...].range(of: g.term, options: [.caseInsensitive]) {
        if s[r].link == nil {
          s[r].link = URL(string: "decifra-term:\(i)")
          s[r].underlineStyle = .single
          s[r].foregroundColor = .seal
        }
        from = r.upperBound
      }
    }
    return s
  }
}
