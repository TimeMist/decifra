import DecifraCore
import Foundation
import ImageIO
import Testing

let lettersDir = repoRoot.appendingPathComponent("samples/letters")

@Test func pdfReadsEachPage() {
  let pages = PDFText.pages(from: lettersDir.appendingPathComponent("aima-convocatoria.pdf"))
  #expect(pages.count == 2)
  #expect(pages[0].contains("Convocatória"))
  #expect(pages[0].contains("AIMA-2026/0458812"))
  #expect(pages[1].contains("reagendamento"))
}

@Test func pdfKeepsLineBreaks() {
  let page = PDFText.pages(from: lettersDir.appendingPathComponent("financas-coima.pdf"))[0]
  #expect(page.components(separatedBy: "\n").contains("Oleksandr Kovalenko"))
}

@Test func pdfUnreadableFileGivesNoPages() {
  #expect(PDFText.pages(from: lettersDir.appendingPathComponent("financas-coima.txt")).isEmpty)
}

@Test func joinPagesKeepsOrder() {
  #expect(Pages.join(["um", "dois"]) == "um\n\n--- page break ---\n\ndois")
}

@Test func ocrReadsScannedSample() async throws {
  let src = CGImageSourceCreateWithURL(lettersDir.appendingPathComponent("financas-coima-p1.png") as CFURL, nil)!
  let text = try await OCR.text(from: CGImageSourceCreateImageAtIndex(src, 0, nil)!)
  #expect(text.contains("123456780"))
  #expect(text.contains("dias úteis"))
  #expect(text.components(separatedBy: "\n").count > 10)
}

@Test func pdfPageWithoutTextIsRenderedForOCR() async throws {
  let image = try #require(PDFText.pageImage(from: lettersDir.appendingPathComponent("financas-coima.pdf"), page: 0))
  #expect(image.width > 1000)
  #expect(try await OCR.text(from: image).contains("123456780"))
}
