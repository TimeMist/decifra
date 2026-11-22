import DecifraCore
import SwiftUI

struct AskView: View {
  @Environment(AppModel.self) private var app
  let id: UUID
  @State private var question = ""
  @State private var busy = false
  @State private var error: String?

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        Text("Answers come only from what the letter says. When this iPhone can run Apple Intelligence, your question never leaves it.")
          .foregroundStyle(.secondary)
        ForEach(app.store.letter(id)?.qa ?? [], id: \.at) { qa in
          VStack(alignment: .leading, spacing: 6) {
            Text(qa.question).font(.headline)
            Text(qa.answer)
            RouteBadge(source: qa.source)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding()
          .background(RoundedRectangle(cornerRadius: 12).fill(Color(.secondarySystemBackground)))
        }
        TextField("Your question", text: $question, prompt: Text("Can I pay in instalments?"), axis: .vertical)
          .lineLimit(2...5)
          .accessibilityIdentifier("Your question")
          .textFieldStyle(.roundedBorder)
          .onSubmit { Task { await ask() } }
        if let error { Text(error).foregroundStyle(Color.urgent) }
        Button { Task { await ask() } } label: { Text(busy ? "Thinking…" : "Ask").frame(maxWidth: .infinity, minHeight: 44) }
          .buttonStyle(.borderedProminent)
          .disabled(busy || question.trimmingCharacters(in: .whitespaces).isEmpty)
        Text(Copy.disclaimer).font(.footnote).foregroundStyle(.secondary)
      }
      .padding()
    }
    .navigationTitle("Ask about this letter")
    .navigationBarTitleDisplayMode(.inline)
  }

  private func ask() async {
    guard var letter = app.store.letter(id), !question.trimmingCharacters(in: .whitespaces).isEmpty, !busy else { return }
    busy = true
    error = nil
    defer { busy = false }
    do {
      // Follow-ups are in English, so only availability and length decide the route.
      let (qa, receipt) = try await app.service.askFollowUp(question, letter: letter, appleModel: app.appleState(language: "en"))
      if let receipt { try app.store.addReceipt(receipt) }
      letter.qa.append(qa)
      try app.store.save(letter)
      question = ""
    } catch {
      self.error = "No answer this time: \(error.localizedDescription). Try again in a moment."
    }
  }
}

struct ReceiptsView: View {
  @Environment(AppModel.self) private var app
  let id: UUID
  static let kind = ["read": "Explaining the letter", "followup": "A follow-up question", "reply": "Drafting a reply"]

  var body: some View {
    let receipts = app.store.receipts(for: id)
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        Text("Every request sent to the cloud for this letter, exactly as it was sent. Blue seals mark details that stayed on this iPhone.")
          .foregroundStyle(.secondary)
        if receipts.isEmpty {
          Label("Nothing from this letter has left your device.", systemImage: "checkmark.shield").foregroundStyle(Color.local)
        }
        ForEach(receipts, id: \.id) { r in
          VStack(alignment: .leading, spacing: 6) {
            Text(Self.kind[r.kind] ?? r.kind).font(.headline)
            Text("\(r.at.formatted(date: .abbreviated, time: .shortened)) · sent to \(r.model)").font(.footnote).foregroundStyle(.secondary)
            SealedText(text: r.sentText, known: Set(app.store.letter(id)?.redaction.map.keys ?? [:].keys))
          }
        }
      }
      .padding()
    }
    .navigationTitle("What left your device")
    .navigationBarTitleDisplayMode(.inline)
  }
}

struct YourDataView: View {
  @Environment(AppModel.self) private var app
  @State private var confirm = false
  @State private var done = false

  var body: some View {
    List {
      Section {
        Text("Your letters, their explanations and the list of what was sent are stored only on this iPhone, encrypted while it is locked. There is no account.")
      }
      Section("What does leave this iPhone, and why") {
        Text("The redacted letter or follow-up you approved, when it's explained in the cloud by Google's Gemini through Firebase. You see it first, with your details sealed.")
        Text("An anonymous sign-in ID and an App Check token, so the service can't be abused. They carry no name or email.")
        Text("The type of letter (for example \"AIMA appointment summons\"), to look up its public list of typical documents.")
      }
      Section {
        if done {
          Label("Everything is deleted from this iPhone.", systemImage: "checkmark.circle").foregroundStyle(Color.local)
        } else {
          Button("Delete everything", role: .destructive) { confirm = true }.frame(minHeight: 44)
        }
      }
    }
    .navigationTitle("Your data")
    .confirmationDialog("Delete every letter and receipt from this iPhone? This can't be undone.", isPresented: $confirm, titleVisibility: .visible) {
      Button("Delete everything", role: .destructive) { app.store.deleteEverything(); done = true }
    }
  }
}
