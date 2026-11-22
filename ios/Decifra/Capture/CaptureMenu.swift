import DecifraCore
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// The four ways in: scan, photos, a PDF from Files, or a bundled sample. Everything is read on this iPhone.
struct CaptureMenu: View {
  /// Called with one string per page.
  let onPages: ([String]) -> Void
  @State private var scanning = false
  @State private var importing = false
  @State private var picked: [PhotosPickerItem] = []
  @State private var working = false
  @State private var error: String?

  static let samples = ["financas-coima", "financas-liquidacao", "financas-falta-entrega",
                        "aima-convocatoria", "aima-documentos", "aima-renovacao"]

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
        ForEach(Self.samples, id: \.self) { name in Button(name) { load { await PDFText.readPages(from: Self.sampleURL(name)) } } }
      } label: { Label("Try a sample", systemImage: "envelope.open") }
      if working { ProgressView("Reading on this iPhone…") }
      if let error { Text(error).foregroundStyle(.red).font(.footnote) }
    }
    .disabled(working)
    .fullScreenCover(isPresented: $scanning) {
      Scanner(onDone: { images in scanning = false; load { await Self.ocr(images) } }, onCancel: { scanning = false })
        .ignoresSafeArea()
    }
    .fileImporter(isPresented: $importing, allowedContentTypes: [.pdf]) { result in
      guard case let .success(url) = result else { return }
      load {
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        return await PDFText.readPages(from: url)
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
        return await Self.ocr(images)
      }
    }
  }

  static func sampleURL(_ name: String) -> URL { Bundle.main.url(forResource: name, withExtension: "pdf")! }

  static func ocr(_ images: [CGImage]) async -> [String] {
    var pages: [String] = []
    for image in images { pages.append((try? await OCR.text(from: image)) ?? "") }
    return pages
  }

  private func load(_ read: @escaping () async -> [String]) {
    working = true
    error = nil
    Task {
      let pages = await read()
      working = false
      if pages.allSatisfy({ $0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }) {
        error = "No text found. Try a clearer photo with the whole page in view."
      } else {
        onPages(pages)
      }
    }
  }
}
