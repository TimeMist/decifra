import CoreGraphics
import DecifraCore
import Foundation
import ImageIO
import Testing

// Privacy after OCR, with Apple's Vision (the iPhone's reader): every sample photo and scanned PDF is read, redacted with
// its country's rules, and every value in the sample's "--- PII ---" footer must be sealed. Mirrors web ocr-samples.test.ts.

private func country(_ id: String) -> String { id.hasPrefix("es-") ? "es" : "pt" }
private func flat(_ s: String) -> String { s.lowercased().replacingOccurrences(of: #"\s+"#, with: "", options: .regularExpression) }

private func expectSealed(_ text: String, _ id: String, _ source: String) {
  let pack = Jurisdiction.forID(country(id))
  let sealed = flat(Redactor.redact(text, rules: pack.redaction).redacted)
  let digits = sealed.replacingOccurrences(of: #"\D"#, with: " ", options: .regularExpression)
  for value in Samples.pii(id) {
    #expect(!sealed.contains(flat(value)), "\(source): \"\(value)\" left the device")
    // A number plate misread by one character, or an email whose domain survived, still identifies the person.
    if let at = value.firstIndex(of: "@") {
      #expect(!sealed.contains(flat(String(value[value.index(after: at)...]))), "\(source): domain of \"\(value)\" left the device")
    }
    if value.wholeMatch(of: /(?=.*\d)[A-Z0-9]{2}(-[A-Z0-9]{2}){2}/) != nil {
      let v = Array(flat(value)), s = Array(sealed)
      for i in stride(from: 0, through: s.count - v.count, by: 1) {
        let wrong = v.indices.filter { s[i + $0] != v[$0] }.count
        if wrong <= 1 { Issue.record("\(source): \(String(s[i..<i + v.count])) (misread \(value)) left the device") }
      }
    }
    // A partly misread number still leaks if most of its digits survive.
    for run in value.matches(of: /\d{6,}/).map({ String($0.output) }) {
      #expect(digits.range(of: #"\b\#(run)\b"#, options: .regularExpression) == nil, "\(source): digits of \"\(value)\" left the device")
    }
  }
}

@Test("every personal detail in a sample photo is sealed after Vision OCR", arguments: Samples.all)
func photoSealed(_ id: String) async throws {
  let dir = repoRoot.appendingPathComponent("samples/letters")
  let photos = try FileManager.default.contentsOfDirectory(atPath: dir.path)
    .filter { $0.hasPrefix("\(id).photo") && $0.hasSuffix(".jpg") }
    .sorted { ($0.count, $0) < ($1.count, $1) } // page 1 (".photo.jpg") before ".photo-2.jpg"
  try #require(!photos.isEmpty, "no photo for \(id)")
  var pages: [String] = []
  for p in photos {
    let src = try #require(CGImageSourceCreateWithURL(dir.appendingPathComponent(p) as CFURL, nil))
    let image = try #require(CGImageSourceCreateImageAtIndex(src, 0, nil))
    pages.append(try await OCR.text(from: image, language: Jurisdiction.forID(country(id)).ocr.vision))
  }
  expectSealed(Pages.join(pages), id, "\(id) photo")
}

@Test("every personal detail in a scanned PDF is sealed after Vision OCR", arguments: Samples.all)
func scanSealed(_ id: String) async throws {
  let url = repoRoot.appendingPathComponent("samples/letters/\(id).scan.pdf")
  #expect(PDFText.pages(from: url).allSatisfy { $0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }, "\(id) scan has a text layer")
  let pages = await PDFText.readPages(from: url, language: Jurisdiction.forID(country(id)).ocr.vision)
  try #require(pages.joined().count > 200, "\(id) scan read almost nothing")
  expectSealed(Pages.join(pages), id, "\(id) scan")
}
