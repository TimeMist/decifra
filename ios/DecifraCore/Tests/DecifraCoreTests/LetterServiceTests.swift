import DecifraCore
import Foundation
import Testing

let brain = Brain.bundled
let cloud = RouteDecision(route: .cloudRedacted, reason: "test")
let local = RouteDecision(route: .local, reason: "test")
let coima = Samples.letter("financas-coima")

func service(_ fake: FakeModelClient) -> LetterService { LetterService(model: fake, brain: brain) }

@Test("cloud read sends only sealed text", arguments: Samples.names)
func cloudReadSendsOnlySealedText(_ name: String) async throws {
  let text = Samples.letter(name)
  let fake = FakeModelClient { c, _ in reply(caseFileJSON(), c.route) }
  let out = await service(fake).read(text: text, redaction: Redactor.redact(text, rules: brain.redaction), decision: cloud)
  guard case let .done(_, _, source, receipt) = out else { Issue.record("expected done"); return }
  #expect(fake.calls.count == 1 && fake.calls[0].route == .cloudRedacted && fake.calls[0].kind == .caseFile)
  let sent = squash(fake.calls[0].prompt)
  for value in Samples.pii(name) { #expect(!sent.contains(squash(value)), "\(value) sent to cloud") }
  #expect(receipt?.sentText == fake.calls[0].prompt)
  #expect(receipt?.kind == "read" && receipt?.model == brain.cloudModel)
  #expect(source == .inCloud)
}

@Test("local read uses .local with original text and no receipt")
func localRead() async {
  let fake = FakeModelClient { c, _ in reply(caseFileJSON(), c.route) }
  let out = await service(fake).read(text: coima, redaction: Redactor.redact(coima, rules: brain.redaction), decision: local)
  guard case let .done(_, _, source, receipt) = out else { Issue.record("expected done"); return }
  #expect(fake.calls.map(\.route) == [.local])
  #expect(fake.calls[0].prompt.contains("Oleksandr Kovalenko"))
  #expect(receipt == nil && source == .onDevice)
}

@Test("local read result is stored sealed")
func localReadStoredSealed() async {
  let fake = FakeModelClient { c, _ in reply(caseFileJSON(summary: "A fine for OLEKSANDR KOVALENKO."), c.route) }
  let out = await service(fake).read(text: coima, redaction: Redactor.redact(coima, rules: brain.redaction), decision: local)
  guard case let .done(cf, red, _, _) = out else { Issue.record("expected done"); return }
  #expect(!cf.summary.lowercased().contains("kovalenko"))
  #expect(Redactor.restore(cf.summary, map: red.map) == "A fine for OLEKSANDR KOVALENKO.")
}

@Test("local read parses fenced JSON and validates")
func localReadFencedJSON() async {
  let fake = FakeModelClient { c, _ in reply("```json\n" + caseFileJSON().replacingOccurrences(of: #""soon""#, with: #""whenever""#) + "\n```", c.route) }
  let out = await service(fake).read(text: coima, redaction: Redactor.redact(coima, rules: brain.redaction), decision: local)
  guard case let .done(cf, _, _, _) = out else { Issue.record("expected done"); return }
  #expect(cf.urgency == "info_only")
  #expect(cf.amount?.value == 150) // "€ 150,00" is quoted from the sample, so it survives validation
  #expect(cf.deadline == .relative(count: 15, unit: "business_days", from: "receiving this letter", sourceQuote: "15 dias úteis a contar da notificação"))
}

@Test("local read failure returns needsReview, never calls cloud")
func localFailureNeedsReview() async {
  let fake = FakeModelClient { c, _ in if c.route == .local { throw FakeModelClient.Failed() }; return reply(caseFileJSON(), c.route) }
  let out = await service(fake).read(text: coima, redaction: Redactor.redact(coima, rules: brain.redaction), decision: local)
  guard case let .needsReview(reason) = out else { Issue.record("expected needsReview"); return }
  #expect(reason == "The on-device model couldn't read this letter")
  #expect(!fake.calls.contains { $0.route == .cloudRedacted })
}

@Test("unparseable local reply returns needsReview")
func localGarbageNeedsReview() async {
  let fake = FakeModelClient { c, _ in reply("**Case File** not JSON", c.route) }
  let out = await service(fake).read(text: coima, redaction: Redactor.redact(coima, rules: brain.redaction), decision: local)
  guard case .needsReview = out else { Issue.record("expected needsReview"); return }
}

@Test("failed read leaves nothing saved and is retryable")
func failedReadRetryable() async {
  let fake = FakeModelClient { c, i in if i == 0 { throw FakeModelClient.Failed() }; return reply(caseFileJSON(), c.route) }
  let svc = service(fake)
  let red = Redactor.redact(coima, rules: brain.redaction)
  guard case .needsReview = await svc.read(text: coima, redaction: red, decision: local) else { Issue.record("first should fail"); return }
  guard case .done = await svc.read(text: coima, redaction: red, decision: local) else { Issue.record("retry should succeed"); return }
}

@Test("source comes from the reply")
func sourceFromReply() async {
  let fake = FakeModelClient { _, _ in ModelReply(text: caseFileJSON(), source: .inCloud) }
  let out = await service(fake).read(text: coima, redaction: Redactor.redact(coima, rules: brain.redaction), decision: local)
  guard case let .done(_, _, source, _) = out else { Issue.record("expected done"); return }
  #expect(source == .inCloud)
}

func coimaLetter(qa: [QA] = []) -> Letter {
  let red = Redactor.redact(coima, rules: brain.redaction)
  return Letter(id: UUID(), createdAt: Date(), title: "A fine", pages: [coima], originalText: coima, redaction: red,
                caseFile: baseCF, caseSource: .inCloud, receivedOn: nil, doneSteps: [], qa: qa)
}

@Test("follow-up local passes history and the restored case file")
func followUpLocal() async throws {
  let history = [QA(question: "What is this?", answer: "A fine.", source: .onDevice, at: Date())]
  let fake = FakeModelClient { c, _ in reply("Yes, [NAME_1] must pay.", c.route) }
  let letter = coimaLetter(qa: history)
  let (qa, receipt) = try await service(fake).askFollowUp("Must I pay?", letter: letter, appleModel: .ready)
  #expect(fake.calls.map(\.route) == [.local])
  #expect(fake.calls[0].history == history)
  #expect(fake.calls[0].prompt.contains("A fine for \(letter.redaction.map["[NAME_1]"]!)."))
  #expect(fake.calls[0].prompt.contains("Must I pay?"))
  #expect(qa.answer == "Yes, \(letter.redaction.map["[NAME_1]"]!) must pay." && qa.source == .onDevice)
  #expect(receipt == nil)
}

@Test("follow-up switches to cloud when the on-device context is full")
func followUpCloudWhenFull() async throws {
  let long = String(repeating: "Oleksandr Kovalenko pagou. ", count: 500)
  let history = [QA(question: "Tell me everything", answer: long, source: .onDevice, at: Date())]
  let fake = FakeModelClient { c, _ in reply("Hi [NAME_1]", c.route) }
  let letter = coimaLetter(qa: history)
  let (qa, receipt) = try await service(fake).askFollowUp("O meu NIF é 123456780, devo pagar?", letter: letter, appleModel: .ready)
  #expect(fake.calls.map(\.route) == [.cloudRedacted])
  #expect(fake.calls[0].history.isEmpty)
  #expect(!fake.calls[0].prompt.contains("Oleksandr") && !fake.calls[0].prompt.contains("123456780"))
  #expect(qa.answer == "Hi \(letter.redaction.map["[NAME_1]"]!)" && qa.source == .inCloud)
  #expect(receipt?.sentText == fake.calls[0].prompt && receipt?.kind == "followup" && receipt?.letterId == letter.id)
}

@Test("follow-up goes to cloud when Apple model unavailable")
func followUpCloudWhenUnavailable() async throws {
  let fake = FakeModelClient { c, _ in reply("ok", c.route) }
  _ = try await service(fake).askFollowUp("Q?", letter: coimaLetter(), appleModel: .notEnabled)
  #expect(fake.calls.map(\.route) == [.cloudRedacted])
}

@Test("follow-up retries in the cloud once when local throws")
func followUpRetriesCloud() async throws {
  let fake = FakeModelClient { c, _ in if c.route == .local { throw FakeModelClient.Failed() }; return reply("ok", c.route) }
  let (qa, receipt) = try await service(fake).askFollowUp("Q?", letter: coimaLetter(), appleModel: .ready)
  #expect(fake.calls.map(\.route) == [.local, .cloudRedacted])
  #expect(!fake.calls[1].prompt.contains("Oleksandr"))
  #expect(qa.source == .inCloud && receipt != nil)
}

@Test("follow-up cloud failure throws")
func followUpCloudFailureThrows() async {
  let fake = FakeModelClient { _, _ in throw FakeModelClient.Failed() }
  await #expect(throws: (any Error).self) { try await service(fake).askFollowUp("Q?", letter: coimaLetter(), appleModel: .ready) }
  #expect(fake.calls.count == 2)
}

@Test("extraNamePass seals names the model finds and ignores names not in the text")
func extraNamePassSeals() async {
  let r = Redaction(redacted: "O Sr. Rui Costa paga. Rui Costa assina.", map: [:])
  let fake = FakeModelClient { c, _ in reply(#"```json\n["Rui Costa", "Ninguém Aqui"]\n```"#.replacingOccurrences(of: "\\n", with: "\n"), c.route) }
  let out = await service(fake).extraNamePass(r)
  #expect(out.redacted == "O Sr. [CUSTOM_1] paga. [CUSTOM_1] assina.")
  #expect(out.map == ["[CUSTOM_1]": "Rui Costa"])
  #expect(fake.calls.map(\.route) == [.local] && fake.calls[0].prompt.contains("O Sr. Rui Costa paga."))
}

@Test("extraNamePass returns input unchanged on error")
func extraNamePassError() async {
  let r = Redaction(redacted: "O Sr. Rui Costa paga.", map: [:])
  #expect(await service(FakeModelClient { _, _ in throw FakeModelClient.Failed() }).extraNamePass(r) == r)
  #expect(await service(FakeModelClient { c, _ in reply("Rui Costa", c.route) }).extraNamePass(r) == r)
}
