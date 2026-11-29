import DecifraCore
import SwiftUI

private func hex(_ v: UInt32) -> UIColor {
  UIColor(red: CGFloat(v >> 16 & 0xff) / 255, green: CGFloat(v >> 8 & 0xff) / 255, blue: CGFloat(v & 0xff) / 255, alpha: 1)
}
private func dyn(_ light: UInt32, _ dark: UInt32) -> Color { Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? hex(dark) : hex(light) }) }

/// Hand-mirrored from shared/design/tokens.json ("the letter, annotated").
extension Color {
  static let ground = dyn(0xf6f6f3, 0x0f141c)
  static let sheet = dyn(0xfbfbf8, 0x1a202b)
  static let ink = dyn(0x1c2333, 0xebebe6)
  static let rule = dyn(0xdcdad3, 0x2f3846)
  static let strip = dyn(0x0d1b2e, 0x16223a)
  static let stripMuted = dyn(0xc9d1de, 0xb9c2d1)
  static let stamp = dyn(0x6b47b3, 0xb59bf2)
  static let mark = dyn(0xffe14d, 0x6b5a12)
  static let note = dyn(0xfbf5cf, 0x2b2817)
  static let action = dyn(0x1b2b66, 0x8ea2ff)
  static let actionInk = dyn(0xffffff, 0x0d1430)
}

extension Font {
  /// Gothic A1 is the web's display face; SF Pro Rounded-free bold system type carries it natively.
  static func display(_ style: Font.TextStyle) -> Font { .system(style, design: .default).weight(.bold) }
  static func doc(_ style: Font.TextStyle) -> Font { .system(style, design: .serif) }
}

/// A sheet of paper: the letter, sample cards and the checklist sit on it.
struct Paper: ViewModifier {
  var padding: CGFloat = 16
  func body(content: Content) -> some View {
    content.padding(padding)
      .background(RoundedRectangle(cornerRadius: 4).fill(Color.sheet).shadow(color: .black.opacity(0.12), radius: 10, y: 6))
  }
}
extension View { func paper(_ padding: CGFloat = 16) -> some View { modifier(Paper(padding: padding)) } }

/// The urgency as a rubber stamp: the inked plate for "Act now", the same ink set in type for the calmer levels.
struct StampView: View {
  let urgency: String
  var onDark = false
  var body: some View {
    if urgency == "act_now" {
      Image("Stamp").resizable().scaledToFit().frame(width: 128).accessibilityLabel(Copy.urgency[urgency] ?? "")
    } else {
      Text((Copy.urgency[urgency] ?? "").uppercased())
        .font(.footnote.weight(.heavy)).tracking(1)
        .foregroundStyle(onDark ? Color.stamp.mix(with: .white, by: 0.45) : Color.stamp)
        .padding(.horizontal, 10).padding(.vertical, 6)
        .overlay(RoundedRectangle(cornerRadius: 5).strokeBorder(style: StrokeStyle(lineWidth: 2)).foregroundStyle(onDark ? Color.stamp.mix(with: .white, by: 0.45) : Color.stamp))
        .rotationEffect(.degrees(-6))
        .padding(8)
    }
  }
}

/// A pinned note, as in the margin of the web letter view.
struct PinnedNote<Content: View>: View {
  let title: String
  @ViewBuilder let content: Content
  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(title).font(.display(.subheadline)).foregroundStyle(Color.ink)
      content.font(.subheadline).foregroundStyle(Color.ink)
    }
    .padding(.top, 16).padding([.horizontal, .bottom], 12)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(RoundedRectangle(cornerRadius: 2).fill(Color.note).shadow(color: .black.opacity(0.18), radius: 6, y: 4))
    .overlay(alignment: .top) { Image("Pin").resizable().frame(width: 26, height: 26).offset(y: -13).accessibilityHidden(true) }
    .accessibilityElement(children: .combine)
  }
}

extension Color {
  /// The web's seal blue (#2440c9 light, #8ea2ff dark).
  static let seal = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.557, green: 0.635, blue: 1, alpha: 1) : UIColor(red: 0.141, green: 0.251, blue: 0.788, alpha: 1) })
  static let sealInk = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.051, green: 0.078, blue: 0.188, alpha: 1) : .white })
  static let local = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.435, green: 0.827, blue: 0.627, alpha: 1) : UIColor(red: 0.122, green: 0.478, blue: 0.302, alpha: 1) })
  static let urgent = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 1, green: 0.541, blue: 0.502, alpha: 1) : UIColor(red: 0.702, green: 0.149, blue: 0.118, alpha: 1) })
  static let soon = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.898, green: 0.714, blue: 0.361, alpha: 1) : UIColor(red: 0.541, green: 0.353, blue: 0, alpha: 1) })
}

enum Copy {
  static let disclaimer = "This is an explanation, not legal advice. Check with the agency."
  static let notFound = "Not found in the letter"
  /// The model found one, but its quote didn't check out against the letter: never claim there is none.
  static let unconfirmed = "Couldn't confirm it. Check the letter itself"
  static let estimate = "Estimate — confirm with the agency"
  static let onDevice = "On this device"
  static let cloud = "Cloud, redacted"
  static let noName = "We couldn't find your name automatically. If it's in the letter, tap it to hide it before sending."

  static let kindLabel = [
    "NIF": "tax number", "NISS": "social security no.", "IBAN": "bank account", "POSTCODE": "postcode", "PHONE": "phone",
    "EMAIL": "email", "PROCESS": "process number", "DOCREF": "reference", "DOB": "date of birth", "NAME": "your name",
    "ADDRESS": "your address", "PLATE": "number plate", "CUSTOM": "hidden by you",
  ]

  static let urgency = ["act_now": "Act now", "soon": "Act soon", "info_only": "For your information"]

  static func date(_ iso: String) -> String {
    let p = iso.split(separator: "-").compactMap { Int($0) }
    guard p.count == 3, let d = Calendar(identifier: .gregorian).date(from: DateComponents(year: p[0], month: p[1], day: p[2])) else { return iso }
    return d.formatted(.dateTime.day().month(.abbreviated).year().locale(Locale(identifier: "en_GB")))
  }

  static func left(_ iso: String) -> String {
    let n = Deadlines.daysLeft(iso, today: Deadlines.today())
    return n > 1 ? "\(n) days left" : n == 1 ? "1 day left" : n == 0 ? "Due today" : "Deadline passed"
  }

  static func workingLeft(_ iso: String, holidays: Set<String>) -> String {
    let n = Deadlines.businessDaysLeft(iso, today: Deadlines.today(), holidays: holidays)
    return n > 1 ? "\(n) working days left" : n == 1 ? "1 working day left" : n == 0 ? "Due today" : "Deadline passed"
  }

  static func money(_ v: Double, currency: String) -> String { v.formatted(.currency(code: currency).locale(Locale(identifier: "en_GB"))) }

  /// The web's SAMPLES (web/src/ui/Home.tsx).
  static let samples: [(id: String, label: String, country: String)] = [
    ("financas-coima", "Fine for a late tax return (Finanças)", "pt"),
    ("financas-liquidacao", "Tax assessment to pay (Finanças)", "pt"),
    ("financas-falta-entrega", "Missing VAT return (Finanças)", "pt"),
    ("aima-convocatoria", "Appointment summons (AIMA)", "pt"),
    ("aima-documentos", "Missing documents (AIMA)", "pt"),
    ("aima-renovacao", "Residence card expiring (AIMA)", "pt"),
    ("seguranca-social-divida", "Unpaid contributions (Segurança Social)", "pt"),
    ("ansr-contraordenacao", "Speeding fine (ANSR)", "pt"),
    ("tribunal-citacao", "Court summons (Tribunal)", "pt"),
    ("es-aeat-requerimiento", "Request for tax documents (Agencia Tributaria)", "es"),
    ("es-seguridad-social-deuda", "Unpaid self-employed contributions (Seguridad Social)", "es"),
    ("es-extranjeria-huellas", "Fingerprint appointment for your TIE (Extranjería)", "es"),
  ]
  static func sampleCountry(_ id: String?) -> String? { samples.first { $0.id == id }?.country }
}

struct RouteBadge: View {
  let source: InferenceSource
  var body: some View {
    let local = source == .onDevice
    Label(local ? Copy.onDevice : Copy.cloud, systemImage: local ? "iphone" : "lock.icloud")
      .font(.footnote.weight(.semibold))
      .foregroundStyle(local ? Color.local : Color.seal)
      .padding(.horizontal, 10).padding(.vertical, 5)
      .fixedSize(horizontal: false, vertical: true)
      .background(RoundedRectangle(cornerRadius: 14).strokeBorder(local ? Color.local : Color.seal, lineWidth: 1))
  }
}

struct ModelStatusView: View {
  let state: AppleModelState
  var body: some View {
    Label(text, systemImage: state == .ready ? "checkmark.shield" : "icloud")
      .font(.footnote)
      .foregroundStyle(state == .ready ? Color.local : Color.secondary)
  }
  var text: String {
    switch state {
    case .ready, .languageUnsupported: "On-device AI is ready. Short letters and follow-up questions stay on this iPhone."
    case .notEnabled: "Apple Intelligence is off, so letters are explained in the cloud after your details are removed. Turn it on in Settings to keep them on this iPhone."
    case .notReady: "Apple's on-device model is still downloading. Letters still work meanwhile, in the cloud after your details are removed."
    case .notEligible: "This iPhone can't run on-device AI, so letters are explained in the cloud after your details are removed."
    }
  }
}
