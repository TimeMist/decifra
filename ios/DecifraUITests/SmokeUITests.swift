import XCTest

final class SmokeUITests: XCTestCase {
  override func setUp() { continueAfterFailure = false }

  func testLaunches() {
    let app = XCUIApplication()
    app.launchArguments = ["-uiTestCloudOnly"]
    app.launch()
    XCTAssertTrue(app.staticTexts["Decifra"].waitForExistence(timeout: 10))
  }

  /// Apple model off → a sample letter must stop at the review gate, and only go to the cloud on Send.
  func testSampleLetterReachesReviewGate() {
    let app = XCUIApplication()
    app.launchArguments = ["-uiTestCloudOnly"]
    app.launch()
    let sample = app.buttons["Fine for a late tax return (Finanças)"]
    XCTAssertTrue(sample.waitForExistence(timeout: 5))
    sample.tap()
    XCTAssertTrue(app.buttons["Explain this letter"].waitForExistence(timeout: 10))
    app.buttons["Explain this letter"].tap()
    XCTAssertTrue(app.buttons["Continue"].waitForExistence(timeout: 20))
    app.buttons["Continue"].tap()
    XCTAssertTrue(app.staticTexts["Check what leaves your device"].waitForExistence(timeout: 20))
    let send = app.buttons["Send with my details hidden"]
    XCTAssertTrue(send.waitForExistence(timeout: 5))
    send.tap()
    XCTAssertTrue(app.staticTexts["Online, details hidden"].waitForExistence(timeout: 20))
    let deadline = app.staticTexts["Not found in the letter"].exists
      || app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", "15 dias úteis")).firstMatch.exists
    XCTAssertTrue(deadline)
  }

  /// A reply goes through the review gate and comes back with the name restored.
  func testReplyGoesThroughGate() {
    let app = XCUIApplication()
    app.launchArguments = ["-uiTestCloudOnly"]
    app.launch()
    app.buttons["Fine for a late tax return (Finanças)"].tap()
    XCTAssertTrue(app.buttons["Explain this letter"].waitForExistence(timeout: 10))
    app.buttons["Explain this letter"].tap()
    XCTAssertTrue(app.buttons["Continue"].waitForExistence(timeout: 20))
    app.buttons["Continue"].tap()
    XCTAssertTrue(app.buttons["Send with my details hidden"].waitForExistence(timeout: 20))
    app.buttons["Send with my details hidden"].tap()
    let draft = app.buttons["Draft a reply"]
    XCTAssertTrue(app.staticTexts["Online, details hidden"].waitForExistence(timeout: 20))
    for _ in 0..<12 where !draft.isHittable { app.swipeUp() }
    draft.tap()
    app.buttons["Ask for more time"].tap()
    app.buttons["Draft a reply"].tap()
    XCTAssertTrue(app.buttons["Send to draft the reply"].waitForExistence(timeout: 10))
    app.buttons["Send to draft the reply"].tap()
    XCTAssertTrue(app.staticTexts["Your reply in European Portuguese"].waitForExistence(timeout: 20))
    XCTAssertTrue(app.staticTexts["Exmos. Senhores, Oleksandr Kovalenko vem solicitar a prorrogação do prazo."].exists)
  }

  /// Without Apple Intelligence a follow-up stops at the review gate; nothing is answered until it is sent.
  func testFollowUpGoesThroughGate() {
    let app = XCUIApplication()
    app.launchArguments = ["-uiTestCloudOnly"]
    app.launch()
    app.buttons["Fine for a late tax return (Finanças)"].tap()
    XCTAssertTrue(app.buttons["Explain this letter"].waitForExistence(timeout: 10))
    app.buttons["Explain this letter"].tap()
    XCTAssertTrue(app.buttons["Continue"].waitForExistence(timeout: 20))
    app.buttons["Continue"].tap()
    XCTAssertTrue(app.buttons["Send with my details hidden"].waitForExistence(timeout: 20))
    app.buttons["Send with my details hidden"].tap()
    XCTAssertTrue(app.staticTexts["Online, details hidden"].waitForExistence(timeout: 20))
    let ask = app.buttons["Ask about this letter"]
    for _ in 0..<12 where !ask.isHittable { app.swipeUp() }
    ask.tap()
    let field = app.descendants(matching: .any).matching(identifier: "Your question").firstMatch
    XCTAssertTrue(field.waitForExistence(timeout: 5))
    field.tap(); field.typeText("Can I pay in instalments?")
    app.buttons["Ask"].firstMatch.tap()
    XCTAssertTrue(app.buttons["Send the question"].waitForExistence(timeout: 10))
    XCTAssertFalse(app.staticTexts["You can ask Finanças for a payment plan."].exists)
    app.buttons["Send the question"].tap()
    XCTAssertTrue(app.staticTexts["You can ask Finanças for a payment plan."].waitForExistence(timeout: 20))
  }

  /// Walks every screen and saves screenshots to $SCREENSHOT_DIR (skipped without it), at default and largest text.
  func testScreenshots() throws {
    guard let dir = ProcessInfo.processInfo.environment["SCREENSHOT_DIR"] else { throw XCTSkip("no SCREENSHOT_DIR") }
    for (tag, size) in [("default", "UICTContentSizeCategoryL"), ("xxxl", "UICTContentSizeCategoryAccessibilityXXXL")] {
      let app = XCUIApplication()
      app.launchArguments = ["-uiTestCloudOnly", "-UIPreferredContentSizeCategoryName", size]
      app.launch()
      func shot(_ name: String) {
        sleep(1)
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(dir)/\(tag)-\(name).png"))
      }
      shot("1-home")
      let sample = app.buttons["Fine for a late tax return (Finanças)"]
      for _ in 0..<8 where !(sample.exists && sample.isHittable) { app.swipeUp() }
      sample.tap()
      XCTAssertTrue(app.buttons["Explain this letter"].waitForExistence(timeout: 10))
      app.buttons["Explain this letter"].tap()
      XCTAssertTrue(app.buttons["Continue"].waitForExistence(timeout: 20))
      shot("2-edit")
      app.buttons["Continue"].tap()
      XCTAssertTrue(app.buttons["Send with my details hidden"].waitForExistence(timeout: 20))
      shot("3-gate")
      app.buttons["Send with my details hidden"].tap()
      XCTAssertTrue(app.staticTexts["Online, details hidden"].waitForExistence(timeout: 20))
      shot("4-letter")
      app.swipeUp(); shot("5-letter-more")
      let ask = app.buttons["Ask about this letter"]
      for _ in 0..<12 where !ask.isHittable { app.swipeUp() }
      ask.tap()
      let field = app.descendants(matching: .any).matching(identifier: "Your question").firstMatch
      XCTAssertTrue(field.waitForExistence(timeout: 5))
      field.tap(); field.typeText("Can I pay in instalments?")
      app.buttons["Ask"].firstMatch.tap()
      XCTAssertTrue(app.buttons["Send the question"].waitForExistence(timeout: 10))
      shot("6-ask-gate")
      app.buttons["Send the question"].tap()
      XCTAssertTrue(app.staticTexts["You can ask Finanças for a payment plan."].waitForExistence(timeout: 10))
      shot("6-ask")
      app.navigationBars.buttons.element(boundBy: 0).tap()
      let receipts = app.buttons["What left your device"]
      for _ in 0..<12 where !receipts.isHittable { app.swipeUp() }
      receipts.tap()
      shot("7-receipts")
      app.navigationBars.buttons.element(boundBy: 0).tap()
      app.navigationBars.buttons.element(boundBy: 0).tap()
      app.buttons["Your data"].tap()
      shot("8-data")
      app.terminate()
    }
  }
}
