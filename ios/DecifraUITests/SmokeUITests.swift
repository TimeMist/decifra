import XCTest

final class SmokeUITests: XCTestCase {
  func testLaunches() {
    let app = XCUIApplication()
    app.launch()
    XCTAssertTrue(app.staticTexts["Decifra"].waitForExistence(timeout: 10))
  }
}
