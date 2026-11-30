import DecifraCore
import SwiftUI

enum Screen: Hashable {
  /// A sample id reads its phone photo; "<id>.scan" reads its scanned PDF.
  case add(sample: String?)
  case sample(String)
  case letter(UUID)
  case ask(UUID)
  case reply(UUID)
  case receipts(UUID)
  case data
}

struct HomeView: View {
  @Environment(AppModel.self) private var app
  @Binding var path: [Screen]
  #if DEBUG
    @State private var showDebug = false
  #endif

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 32) {
        VStack(alignment: .leading, spacing: 14) {
          Text("Understand the official letter you just got.")
            .font(.display(.largeTitle))
            .accessibilityAddTraits(.isHeader)
          Text("Letters from the tax office, social security or immigration in Portugal and Spain, explained in plain English: what it is, the deadline, and what to do next. Your name, tax number and address never leave this iPhone.")
            .foregroundStyle(.secondary)
          Button { path.append(.add(sample: nil)) } label: {
            Label("Add a letter", systemImage: "plus").font(.headline).frame(maxWidth: .infinity, minHeight: 48)
          }
          .buttonStyle(.borderedProminent)
          .tint(Color.action)
          ModelStatusView(state: app.appleState(language: "pt"))
          Specimen().padding(.top, 8)
        }

        if !app.store.letters.isEmpty {
          VStack(alignment: .leading, spacing: 12) {
            Text("Your letters").font(.display(.title2)).accessibilityAddTraits(.isHeader)
            ForEach(app.store.letters) { letter in
              NavigationLink(value: Screen.letter(letter.id)) { LetterRow(letter: letter).frame(maxWidth: .infinity, alignment: .leading).paper(14) }
                .buttonStyle(.plain)
            }
          }
        }

        VStack(alignment: .leading, spacing: 12) {
          Text("No letter at hand? Try a sample").font(.display(.title2)).accessibilityAddTraits(.isHeader)
          Text("Made-up letters and people, written to look like real ones. Open one to see it, then let Decifra read it like a photo you took.").font(.footnote).foregroundStyle(.secondary)
          // One place to flip countries: it also sets where the letters you add are from.
          Picker("Country", selection: Bindable(app).country) {
            ForEach(Jurisdiction.bundled.values.sorted { $0.name > $1.name }, id: \.id) { Text($0.name).tag($0.id) }
          }
          .pickerStyle(.segmented)
          Text("Letters you add are read as letters from \(Jurisdiction.forID(app.country).name).").font(.footnote).foregroundStyle(.secondary)
          Group {
            let cc = app.country
            // Not lazy: nine cards, and every one must exist for VoiceOver and UI tests even below the fold.
            let items = Copy.samples.filter { $0.country == cc }
            Grid(horizontalSpacing: 12, verticalSpacing: 12) {
              ForEach(Array(stride(from: 0, to: items.count, by: 2)), id: \.self) { i in
                GridRow(alignment: .top) {
                  ForEach(items[i..<min(i + 2, items.count)], id: \.id) { s in
                    NavigationLink(value: Screen.sample(s.id)) { SampleCard(id: s.id, label: s.label) }
                      .buttonStyle(.plain)
                      .accessibilityLabel(s.label)
                  }
                  if i + 1 >= items.count { Color.clear.gridCellUnsizedAxes([.horizontal, .vertical]) }
                }
              }
            }
          }
        }
      }
      .padding()
    }
    .background(Color.ground)
    .navigationTitle("Decifra")
    .toolbar {
      ToolbarItem(placement: .topBarLeading) {
        Image("Logo").resizable().frame(width: 32, height: 32).accessibilityHidden(true)
      }
      .sharedBackgroundVisibility(.hidden)
      ToolbarItem(placement: .topBarTrailing) {
        Button { path.append(.data) } label: { Label("Your data", systemImage: "hand.raised") }
      }
      #if DEBUG
        ToolbarItem(placement: .topBarLeading) {
          Button { showDebug = true } label: { Image(systemName: "ladybug") }.accessibilityLabel("Debug checks")
        }
      #endif
    }
    #if DEBUG
      .sheet(isPresented: $showDebug) { FirebaseCheckView() }
      .onAppear { if ProcessInfo.processInfo.arguments.contains("-fbcheck") { showDebug = true } }
    #endif
  }
}

struct LetterRow: View {
  let letter: Letter
  var body: some View {
    let cf = letter.caseFile
    VStack(alignment: .leading, spacing: 6) {
      StampView(urgency: cf.urgency, small: true)
      Text(Redactor.restore(letter.title, map: letter.redaction.map)).font(.display(.headline)).foregroundStyle(Color.ink)
      Text(meta).font(.subheadline).foregroundStyle(.secondary)
    }
  }
  var meta: String {
    switch letter.caseFile.deadline {
    case let .absolute(date, _)?: Copy.left(date)
    case .relative?: "Deadline counts from when you received it"
    case nil: letter.caseFile.unconfirmed?.contains("deadline") == true ? "Check the letter for a deadline" : "No deadline in the letter"
    }
  }
}

/// A sample letter as a sheet of paper: who it's from, a few ruled lines, what it is.
struct SampleCard: View {
  let id: String
  let label: String
  var body: some View {
    let parts = label.split(separator: "(", maxSplits: 1)
    let what = parts.first.map { $0.trimmingCharacters(in: .whitespaces) } ?? label
    let who = parts.count > 1 ? String(parts[1].dropLast()) : ""
    VStack(alignment: .leading, spacing: 8) {
      // The real photo of the letter this sample opens.
      if let thumb = CaptureMenu.sampleThumbnail(id) {
        Image(uiImage: thumb).resizable().scaledToFill().frame(height: 104).frame(maxWidth: .infinity).clipped()
      }
      VStack(alignment: .leading, spacing: 6) {
        Text(who).font(.doc(.footnote).weight(.bold)).foregroundStyle(Color.ink)
        Divider()
        Text(what).font(.display(.subheadline)).foregroundStyle(Color.ink).fixedSize(horizontal: false, vertical: true)
      }
      .padding(.horizontal, 12)
      Spacer(minLength: 0)
    }
    .padding(.bottom, 12)
    .frame(maxWidth: .infinity, minHeight: 200, alignment: .topLeading)
    .background(RoundedRectangle(cornerRadius: 4).fill(Color.sheet).shadow(color: .black.opacity(0.12), radius: 10, y: 6))
    .clipShape(RoundedRectangle(cornerRadius: 4))
  }
}

/// The promise, shown: a fragment of a letter with the name sealed and the deadline highlighted.
struct Specimen: View {
  static var fragment: AttributedString {
    func seal(_ s: String) -> AttributedString {
      var a = AttributedString("\u{00A0}\(s)\u{00A0}"); a.backgroundColor = .seal; a.foregroundColor = .sealInk; a.font = .system(.callout).weight(.semibold); return a
    }
    var mark = AttributedString("15 dias úteis"); mark.backgroundColor = .mark
    return AttributedString("Exmo. Senhor ") + seal("your name") + AttributedString("\nNIF: ") + seal("tax number")
      + AttributedString("\n\nDispõe do prazo de ") + mark + AttributedString(" para apresentar defesa.")
  }
  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      ZStack(alignment: .topTrailing) {
        Text(Self.fragment)
          .font(.doc(.callout))
          .foregroundStyle(Color.ink)
          .padding(.trailing, 96)
          .frame(maxWidth: .infinity, alignment: .leading)
          .paper(16)
          .rotationEffect(.degrees(-1))
        NoteCard(title: "Deadline") { Text("15 working days") }
          .frame(width: 120)
          .rotationEffect(.degrees(2))
          .offset(x: 6, y: 40)
      }
      Text("We hide your name, address and ID numbers before anything is sent. Only the letter with those parts hidden is explained online.")
        .font(.footnote).foregroundStyle(.secondary)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Example: a letter with your name and tax number hidden, and the 15-working-day deadline in a note.")
  }
}

/// A sample letter shown large, as a phone photo or a scan, before Decifra reads it.
struct SamplePreview: View {
  @Binding var path: [Screen]
  let id: String
  @State private var scan = false

  var body: some View {
    let label = Copy.samples.first { $0.id == id }?.label ?? id
    let who = label.split(separator: "(").last.map { String($0.dropLast()) } ?? ""
    let pages = [scan ? "\(id).scan" : "\(id).photo", scan ? "\(id).scan-2" : "\(id).photo-2"]
      .compactMap { Bundle.main.url(forResource: $0, withExtension: "jpg").flatMap { UIImage(contentsOfFile: $0.path) } }
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        Text("A made-up letter from \(who). Decifra reads it on this iPhone, hides your personal details, and shows you exactly what it will send before anything leaves your iPhone.")
          .font(.footnote).foregroundStyle(.secondary)
        Picker("How the letter was captured", selection: $scan) {
          Text("Phone photo").tag(false)
          Text("Scan").tag(true)
        }
        .pickerStyle(.segmented)
        Button { path.append(.add(sample: scan ? "\(id).scan" : id)) } label: {
          Text("Explain this letter").font(.headline).frame(maxWidth: .infinity, minHeight: 48)
        }
        .buttonStyle(.borderedProminent).tint(Color.action)
        ForEach(Array(pages.enumerated()), id: \.offset) { i, page in
          Image(uiImage: page).resizable().scaledToFit()
            .clipShape(RoundedRectangle(cornerRadius: 4))
            .shadow(color: .black.opacity(0.12), radius: 10, y: 6)
            .accessibilityLabel("\(scan ? "Scan" : "Phone photo") of the letter, page \(i + 1) of \(pages.count)")
        }
      }
      .padding()
    }
    .background(Color.ground)
    .navigationTitle(label.split(separator: "(").first.map { $0.trimmingCharacters(in: .whitespaces) } ?? label)
    .navigationBarTitleDisplayMode(.inline)
  }
}
