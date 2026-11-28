import DecifraCore
import SwiftUI

struct ReplyView: View {
  @Environment(AppModel.self) private var app
  let id: UUID

  enum Stage { case form, review(Redaction), drafting, done(ReplyDraft), error(String) }
  @State private var stage = Stage.form
  @State private var intent: ReplyIntent?
  @State private var note = ""
  @State private var copied = false

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) { content }.padding()
    }
    .navigationTitle("Draft a reply")
    .navigationBarTitleDisplayMode(.inline)
  }

  private var lang: String { Jurisdiction.forID(app.store.letter(id)?.country).replyLanguageName }

  @ViewBuilder private var content: some View {
    switch stage {
    case .form, .error:
      Text("Choose what you want to say. Decifra writes it in formal \(lang) and shows you the English.")
        .foregroundStyle(.secondary)
      Text("What do you want to do?").font(.headline).accessibilityAddTraits(.isHeader)
      ForEach(ReplyIntent.allCases, id: \.self) { option in
        Button { intent = option } label: {
          HStack {
            Image(systemName: intent == option ? "largecircle.fill.circle" : "circle").foregroundStyle(Color.seal)
            Text(option.label).foregroundStyle(.primary)
            Spacer()
          }
          .frame(minHeight: 44)
          .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(intent == option ? [.isButton, .isSelected] : .isButton)
      }
      TextField("Anything to add? (optional)", text: $note, prompt: Text("I was abroad until 2 December."), axis: .vertical)
        .lineLimit(2...5)
        .textFieldStyle(.roundedBorder)
      if case let .error(message) = stage { Text(message).foregroundStyle(Color.urgent) }
      Button {
        guard let intent, let letter = app.store.letter(id) else { return }
        stage = .review(app.service(letter.country).buildReplyPrompt(intent, note: note, letter: letter))
      } label: { Text("Draft a reply").frame(maxWidth: .infinity, minHeight: 44) }
        .buttonStyle(.borderedProminent)
        .disabled(intent == nil)
    case let .review(prompt):
      ReviewGateView(
        redaction: Binding(get: { prompt }, set: { stage = .review($0) }),
        reason: "Replies are written in the cloud",
        purpose: "your reply is drafted there",
        sendLabel: "Send to draft the reply",
        onSend: { Task { await send(prompt) } },
        onCancel: { stage = .form })
    case .drafting:
      ProgressView("Drafting your reply in \(lang)…").frame(maxWidth: .infinity)
    case let .done(draft):
      Text("Your reply in \(lang)").font(.title2.bold()).accessibilityAddTraits(.isHeader)
      Text(draft.portuguese)
        .font(.system(.body, design: .serif))
        .textSelection(.enabled)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding()
        .background(RoundedRectangle(cornerRadius: 12).fill(Color(.secondarySystemBackground)))
      Button {
        UIPasteboard.general.string = draft.portuguese
        copied = true
      } label: { Text(copied ? "Copied" : "Copy the \(lang) reply").frame(maxWidth: .infinity, minHeight: 44) }
        .buttonStyle(.borderedProminent)
      ShareLink(item: draft.portuguese) { Label("Share", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity, minHeight: 44) }
        .buttonStyle(.bordered)
      Text("What it says in English").font(.headline).accessibilityAddTraits(.isHeader)
      Text(draft.english)
      Text("Read it before you send it. This is a draft, not legal advice.").font(.footnote).foregroundStyle(.secondary)
    }
  }

  private func send(_ prompt: Redaction) async {
    stage = .drafting
    do {
      let draft = try await app.service(app.store.letter(id)?.country).draftReply(prompt, letterId: id)
      try app.store.addReceipt(draft.receipt)
      stage = .done(draft)
    } catch {
      if let failed = error as? CloudSendFailed { try? app.store.addReceipt(failed.receipt) }
      stage = .error("The reply couldn't be drafted: \(error.localizedDescription). Try again.")
    }
  }
}
