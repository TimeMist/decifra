import DecifraCore
import SwiftUI

struct AskView: View {
  @Environment(AppModel.self) private var app
  let id: UUID
  @State private var question = ""
  @State private var busy = false
  @State private var error: String?
  @State private var gate: (question: String, prompt: Redaction, reason: String)?

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        Text("Answers come only from what the letter says. When this iPhone can answer by itself, your question never leaves it. Anything sent online is shown to you first.")
          .foregroundStyle(.secondary)
        ForEach(app.store.letter(id)?.qa ?? [], id: \.at) { qa in
          VStack(alignment: .trailing, spacing: 10) {
            // Your question as a note; the answer on paper, with where it ran.
            Text(qa.question).font(.headline).foregroundStyle(Color.ink)
              .padding(.horizontal, 14).padding(.vertical, 10)
              .background(RoundedRectangle(cornerRadius: 2).fill(Color.note).shadow(color: .black.opacity(0.15), radius: 5, y: 3))
              .rotationEffect(.degrees(0.6))
              .padding(.leading, 40)
            VStack(alignment: .leading, spacing: 10) {
              Text(qa.answer).foregroundStyle(Color.ink)
              OfficialLinksView(texts: [qa.question, qa.answer], country: app.store.letter(id)?.country, title: "Official pages for this")
              RouteBadge(source: qa.source)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .paper(14)
          }
        }
        if let g = gate {
          ReviewGateView(
            redaction: Binding(get: { g.prompt }, set: { gate = (g.question, $0, g.reason) }),
            reason: g.reason,
            purpose: "your question will be answered online",
            sendLabel: "Send the question",
            onSend: { Task { await send(g.question, g.prompt) } },
            onCancel: { gate = nil })
        } else {
        TextField("Your question", text: $question, prompt: Text("Can I pay in instalments?"), axis: .vertical)
          .lineLimit(2...5)
          .accessibilityIdentifier("Your question")
          .textFieldStyle(.roundedBorder)
          .onSubmit { Task { await ask() } }
        if let error { Text(error).foregroundStyle(Color.urgent) }
        Button { Task { await ask() } } label: { Text(busy ? "Thinking…" : "Ask").font(.headline).frame(maxWidth: .infinity, minHeight: 48) }
          .buttonStyle(.borderedProminent).tint(Color.action)
          .disabled(busy || question.trimmingCharacters(in: .whitespaces).isEmpty)
        }
        Text(Copy.disclaimer).font(.footnote).foregroundStyle(.secondary)
      }
      .padding()
    }
    .background(Color.ground)
    .navigationTitle("Ask about this letter")
    .navigationBarTitleDisplayMode(.inline)
  }

  private func ask() async {
    guard let letter = app.store.letter(id), !question.trimmingCharacters(in: .whitespaces).isEmpty, !busy else { return }
    busy = true
    error = nil
    defer { busy = false }
    // Follow-ups are in English, so only availability and length decide the route.
    switch await app.service(letter.country).askFollowUp(question, letter: letter, appleModel: app.appleState(language: "en")) {
    case let .answered(qa): save(qa)
    case let .needsGate(prompt, reason): gate = (question, prompt, reason)
    }
  }

  private func send(_ q: String, _ prompt: Redaction) async {
    guard let letter = app.store.letter(id) else { return }
    gate = nil
    busy = true
    defer { busy = false }
    do {
      let (qa, receipt) = try await app.service(letter.country).sendFollowUp(q, prompt: prompt, letter: letter)
      try? app.store.addReceipt(receipt)
      save(qa)
    } catch {
      if let failed = error as? CloudSendFailed { try? app.store.addReceipt(failed.receipt) }
      self.error = "No answer this time: \(error.localizedDescription). Try again in a moment."
    }
  }

  private func save(_ qa: QA) {
    guard var letter = app.store.letter(id) else { return }
    letter.qa.append(qa)
    do {
      try app.store.save(letter)
      question = ""
    } catch {
      self.error = "The answer couldn't be saved on this iPhone: \(error.localizedDescription)."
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
        Text("Everything sent online for this letter, exactly as it was sent. The blue labels show personal details that were hidden and never left this iPhone.")
          .foregroundStyle(.secondary)
        if receipts.isEmpty {
          Label("Nothing from this letter has left your device.", systemImage: "checkmark.shield").fontWeight(.semibold).foregroundStyle(Color.local)
            .padding(14).frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 10).fill(Color.local.opacity(0.1)))
        }
        ForEach(receipts, id: \.id) { r in
          // A carbon copy of each request: what it was for, when, to which model, and exactly what was sent.
          VStack(alignment: .leading, spacing: 6) {
            Text(Self.kind[r.kind] ?? r.kind).font(.display(.headline)).accessibilityAddTraits(.isHeader)
            Text("\(r.at.formatted(date: .abbreviated, time: .shortened)) · sent to \(r.model)").font(.footnote).foregroundStyle(.secondary)
            SealedText(text: r.sentText, known: Set(app.store.letter(id)?.redaction.map.keys ?? [:].keys))
              .overlay(alignment: .top) { Rectangle().fill(Color.seal).frame(height: 3) }
          }
          .padding(.top, 8)
        }
      }
      .padding()
    }
    .background(Color.ground)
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
        Text("The letter or question you approved, with your personal details hidden, so Google's Gemini AI can explain it. You always see exactly what is sent first.")
        Text("An anonymous code that shows the request comes from the real app, so the service can't be abused. It has no name or email.")
        Text("The type of letter (for example \"AIMA appointment summons\" or \"Agencia Tributaria request for documents\"), to look up its public list of typical documents.")
      }
      Section {
        Picker("Letters you add are from", selection: Bindable(app).country) {
          ForEach(Jurisdiction.bundled.values.sorted { $0.name < $1.name }, id: \.id) { Text($0.name).tag($0.id) }
        }
      } header: { Text("Where you live") } footer: {
        Text("This sets which identity numbers are hidden and which holidays count. Letters you already added keep their country.")
      }
      Section {
        if done {
          Label("Everything is deleted from this iPhone.", systemImage: "checkmark.circle").foregroundStyle(Color.local)
        } else {
          Button("Delete everything", role: .destructive) { confirm = true }.frame(minHeight: 44)
        }
      }
    }
    .scrollContentBackground(.hidden)
    .background(Color.ground)
    .tint(Color.action)
    .navigationTitle("Your data")
    .confirmationDialog("Delete every letter and receipt from this iPhone? This can't be undone.", isPresented: $confirm, titleVisibility: .visible) {
      Button("Delete everything", role: .destructive) { app.store.deleteEverything(); done = true }
    }
  }
}
