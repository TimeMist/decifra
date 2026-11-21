// swift-tools-version: 6.2
import PackageDescription

let package = Package(
  name: "DecifraCore",
  platforms: [.iOS(.v26), .macOS(.v26)],
  products: [.library(name: "DecifraCore", targets: ["DecifraCore"])],
  targets: [
    .target(name: "DecifraCore", resources: [.copy("Resources/brain")]),
    .testTarget(name: "DecifraCoreTests", dependencies: ["DecifraCore"]),
  ]
)
