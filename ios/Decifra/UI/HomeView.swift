import DecifraCore
import SwiftUI

enum Screen: Hashable {
  case add(sample: String?)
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
    List {
      Section {
        VStack(alignment: .leading, spacing: 12) {
          Text("Understand the official letter you just got.")
            .font(.title2.bold())
          Text("Letters from the tax office, social security or immigration in Portugal and Spain, explained in plain English: what it is, the deadline, and what to do next. Your name, tax number and address never leave this iPhone.")
            .foregroundStyle(.secondary)
          Button { path.append(.add(sample: nil)) } label: {
            Label("Add a letter", systemImage: "plus").frame(maxWidth: .infinity, minHeight: 44)
          }
          .buttonStyle(.borderedProminent)
          ModelStatusView(state: app.appleState(language: "pt"))
        }
        .padding(.vertical, 8)
      }

      if !app.store.letters.isEmpty {
        Section("Your letters") {
          ForEach(app.store.letters) { letter in
            NavigationLink(value: Screen.letter(letter.id)) { LetterRow(letter: letter) }
          }
        }
      }

      ForEach(["pt", "es"], id: \.self) { cc in
        Section {
          ForEach(Copy.samples.filter { $0.country == cc }, id: \.id) { s in
            NavigationLink(value: Screen.add(sample: s.id)) { Label(s.label, systemImage: "envelope") }
          }
        } header: {
          Text(cc == "pt" ? "No letter at hand? Try a sample: \(Jurisdiction.forID(cc).name)" : Jurisdiction.forID(cc).name)
        } footer: {
          if cc == "es" { Text("Fictional letters with made-up people, written to look like the real ones.") }
        }
      }
    }
    .navigationTitle("Decifra")
    .toolbar {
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
    VStack(alignment: .leading, spacing: 4) {
      Text(Redactor.restore(letter.title, map: letter.redaction.map)).font(.headline)
      HStack {
        Text(Copy.urgency[cf.urgency] ?? "").foregroundStyle(cf.urgency == "act_now" ? Color.urgent : cf.urgency == "soon" ? Color.soon : .secondary)
        Text(meta).foregroundStyle(.secondary)
      }
      .font(.subheadline)
    }
    .padding(.vertical, 4)
  }
  var meta: String {
    switch letter.caseFile.deadline {
    case let .absolute(date, _)?: Copy.left(date)
    case .relative?: "Deadline counts from when you received it"
    case nil: letter.caseFile.unconfirmed?.contains("deadline") == true ? "Check the letter for a deadline" : "No deadline in the letter"
    }
  }
}
