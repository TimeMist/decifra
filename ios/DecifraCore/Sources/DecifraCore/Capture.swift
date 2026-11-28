import CoreGraphics
import Foundation
import PDFKit
import Vision

public enum Pages {
  /// The web's page-break string, so prompts and redaction see the same text on both platforms.
  public static let pageBreak = "\n\n--- page break ---\n\n"
  public static func join(_ pages: [String]) -> String { pages.joined(separator: pageBreak) }
}

/// On-device text recognition (Vision) in a pack's language, lines in reading order.
public enum OCR {
  public static func text(from image: CGImage, language: String = Jurisdiction.forID(nil).ocr.vision) async throws -> String {
    var request = RecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = [Locale.Language(identifier: language)]
    request.usesLanguageCorrection = true
    let lines = try await request.perform(on: image)
    // Top to bottom (Vision's origin is bottom-left), then left to right for lines at the same height.
    return lines.sorted { a, b in
      let (ya, yb) = (a.boundingBox.cgRect.maxY, b.boundingBox.cgRect.maxY)
      return abs(ya - yb) > 0.005 ? ya > yb : a.boundingBox.cgRect.minX < b.boundingBox.cgRect.minX
    }
    .compactMap { $0.topCandidates(1).first?.string }
    .joined(separator: "\n")
  }
}

public enum PDFText {
  /// The text layer of each page; empty array if the file isn't a readable PDF.
  public static func pages(from url: URL) -> [String] {
    guard let doc = PDFDocument(url: url) else { return [] }
    return (0..<doc.pageCount).map {
      (doc.page(at: $0)?.string ?? "").replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\r", with: "\n")
    }
  }

  /// A page rendered at 3× for OCR (scanned PDFs have no text layer).
  public static func pageImage(from url: URL, page index: Int, scale: CGFloat = 3) -> CGImage? {
    guard let doc = CGPDFDocument(url as CFURL), let page = doc.page(at: index + 1) else { return nil }
    let box = page.getBoxRect(.mediaBox)
    let (w, h) = (Int(box.width * scale), Int(box.height * scale))
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                              space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
    ctx.scaleBy(x: scale, y: scale)
    ctx.translateBy(x: -box.minX, y: -box.minY)
    ctx.drawPDFPage(page)
    return ctx.makeImage()
  }

  /// Text of every page, falling back to OCR for pages with almost no text layer.
  public static func readPages(from url: URL, language: String = Jurisdiction.forID(nil).ocr.vision) async -> [String] {
    var out = pages(from: url)
    for (i, text) in out.enumerated() where text.trimmingCharacters(in: .whitespacesAndNewlines).count < 20 {
      if let image = pageImage(from: url, page: i), let ocr = try? await OCR.text(from: image, language: language) { out[i] = ocr }
    }
    return out
  }
}
