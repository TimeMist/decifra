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
    let pieces = try await request.perform(on: image).compactMap { o in o.topCandidates(1).first.map { (o.boundingBox.cgRect, $0.string) } }
    return readingOrder(pieces)
  }

  /// Vision's pieces (normalized rects, origin bottom-left) as text in reading order:
  /// - pieces that overlap vertically are one printed line (a fold or a tilt splits lines), joined left to right;
  /// - runs of short lines side by side (a letterhead's references beside the address window) are read column by column,
  ///   so a label stays next to its value and an address next to its postcode.
  static func readingOrder(_ pieces: [(rect: CGRect, text: String)]) -> String {
    var lines: [(rect: CGRect, parts: [(CGRect, String)])] = []
    let pageMid = ((pieces.map(\.rect.minX).min() ?? 0) + (pieces.map(\.rect.maxX).max() ?? 1)) / 2
    for p in pieces.sorted(by: { $0.rect.midY > $1.rect.midY }) {
      if let i = lines.firstIndex(where: { l in
        let overlap = min(l.rect.maxY, p.rect.maxY) - max(l.rect.minY, p.rect.minY)
        // Same printed line only when close horizontally too: columns side by side keep a wide gap between them.
        let gap = l.parts.map { max(0, max(p.rect.minX - $0.0.maxX, $0.0.minX - p.rect.maxX)) }.min() ?? 1
        // A table's label and value cells sit on one side of the page; only the column divide keeps pieces apart.
        let sameSide = (l.rect.union(p.rect)).maxX < pageMid || (l.rect.union(p.rect)).minX > pageMid
        return overlap > 0.5 * min(l.rect.height, p.rect.height) && (gap < 0.03 || sameSide) && !l.parts.contains { $0.0.intersects(p.rect.insetBy(dx: 0.002, dy: 0)) }
      }) {
        lines[i].rect = lines[i].rect.union(p.rect)
        lines[i].parts.append(p)
      } else {
        lines.append((p.rect, [p]))
      }
    }
    lines.sort { $0.rect.midY > $1.rect.midY }
    let minX = lines.map(\.rect.minX).min() ?? 0, maxX = lines.map(\.rect.maxX).max() ?? 1
    let mid = (minX + maxX) / 2
    // A line is "short" when it sits clearly on one side of the page's middle.
    // Right column: starts past the middle. Left column: ends before the right quarter (a reference table's values
    // reach past the middle). Anything wider is body text, read in plain top-to-bottom order.
    func side(_ r: CGRect) -> Int { r.minX > mid - 0.02 * (maxX - minX) ? 1 : r.maxX < mid + 0.25 * (maxX - minX) ? 0 : -1 }
    // Per segment between full-width lines: left lines beside the right column, then the right column, then
    // left lines wholly below it ("Assunto:" under the address window), so an address stays with its name.
    var out: [String] = []
    var block: [(side: Int, rect: CGRect, text: String)] = []
    func flush() {
      let rightBottom = block.filter { $0.side == 1 }.map(\.rect.minY).min() ?? -.infinity
      out += block.filter { $0.side == 0 && $0.rect.maxY >= rightBottom }.map(\.text)
        + block.filter { $0.side == 1 }.map(\.text)
        + block.filter { $0.side == 0 && $0.rect.maxY < rightBottom }.map(\.text)
      block = []
    }
    for l in lines {
      let text = l.parts.sorted { $0.0.minX < $1.0.minX }.map(\.1).joined(separator: " ")
      let s = side(l.rect)
      if s < 0 { flush(); out.append(text) } else { block.append((s, l.rect, text)) }
    }
    flush()
    return out.joined(separator: "\n")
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

  /// A page rendered at 2× for OCR (scanned PDFs have no text layer). Not more: Vision drops whole blocks
  /// (an address window, a letterhead line) when a scan is upscaled past its own resolution.
  public static func pageImage(from url: URL, page index: Int, scale: CGFloat = 2) -> CGImage? {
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
