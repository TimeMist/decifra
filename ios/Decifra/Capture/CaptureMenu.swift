import DecifraCore
import ImageIO
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// The four ways in: scan, photos, a PDF from Files, or a bundled sample. Everything is read on this iPhone.
struct CaptureMenu: View {
  /// Called with one string per page.
  /// Vision language for photos and scans (the pack's `ocr.vision`).
  var language = Jurisdiction.forID(nil).ocr.vision
  /// Pages, and the sample's country when a sample was picked.
  let onPages: ([String], String?) -> Void
  @State private var scanning = false
  @State private var importing = false
  @State private var picked: [PhotosPickerItem] = []
  @State private var working = false
  @State private var error: String?

  var body: some View {
    VStack(spacing: 12) {
      if Scanner.isAvailable {
        Button { scanning = true } label: { Label("Scan a letter", systemImage: "doc.viewfinder") }
          .buttonStyle(.borderedProminent)
      }
      PhotosPicker(selection: $picked, maxSelectionCount: 10, matching: .images) {
        Label("Choose photos", systemImage: "photo.on.rectangle")
      }
      Button { importing = true } label: { Label("Open a PDF", systemImage: "doc") }
      Menu {
        ForEach(Copy.samples, id: \.id) { s in Button(s.label) { load(country: s.country) { await Self.samplePages(s.id, language: Jurisdiction.forID(s.country).ocr.vision) } } }
      } label: { Label("Try a sample", systemImage: "envelope.open") }
      if working { ProgressView("Reading on this iPhone…") }
      if let error { Text(error).foregroundStyle(.red).font(.footnote) }
    }
    .disabled(working)
    .fullScreenCover(isPresented: $scanning) {
      Scanner(onDone: { images in scanning = false; load { await Self.ocr(images, language: language) } }, onCancel: { scanning = false })
        .ignoresSafeArea()
    }
    .fileImporter(isPresented: $importing, allowedContentTypes: [.pdf]) { result in
      guard case let .success(url) = result else { return }
      load {
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        return await PDFText.readPages(from: url, language: language)
      }
    }
    .onChange(of: picked) { _, items in
      guard !items.isEmpty else { return }
      picked = []
      load {
        var images: [CGImage] = []
        for item in items {
          if let data = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: data)?.cgImage { images.append(img) }
        }
        return await Self.ocr(images, language: language)
      }
    }
  }

  static func sampleURL(_ name: String) -> URL { Bundle.main.url(forResource: name, withExtension: "pdf")! }

  /// A sample as the user would capture it: its phone photos read with Vision, like the camera path.
  /// Falls back to the digital PDF if the photos aren't bundled.
  static func samplePages(_ id: String, language: String) async -> [String] {
    // "<id>.scan" is the image-only scanned PDF, read with Vision page by page.
    if id.hasSuffix(".scan"), let url = Bundle.main.url(forResource: id, withExtension: "pdf") { return await PDFText.readPages(from: url, language: language) }
    let images = ["\(id).photo", "\(id).photo-2"]
      .compactMap { Bundle.main.url(forResource: $0, withExtension: "jpg") }
      .compactMap { url in CGImageSourceCreateWithURL(url as CFURL, nil).flatMap { CGImageSourceCreateImageAtIndex($0, 0, nil) } }
    return images.isEmpty ? await PDFText.readPages(from: sampleURL(id), language: language) : await ocr(images, language: language)
  }

  static func sampleThumbnail(_ id: String) -> UIImage? {
    Bundle.main.url(forResource: "\(id).thumb", withExtension: "jpg").flatMap { UIImage(contentsOfFile: $0.path) }
  }

  static func ocr(_ images: [CGImage], language: String) async -> [String] {
    var pages: [String] = []
    for image in images { pages.append((try? await OCR.text(from: image, language: language)) ?? "") }
    return pages
  }

  private func load(country: String? = nil, _ read: @escaping () async -> [String]) {
    working = true
    error = nil
    Task {
      let pages = await read()
      working = false
      if pages.allSatisfy({ $0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }) {
        error = "No text found. Try a clearer photo with the whole page in view."
      } else {
        onPages(pages, country)
      }
    }
  }
}
