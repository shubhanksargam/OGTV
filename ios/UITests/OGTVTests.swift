import XCTest

/// The app on a simulated iPhone, against a copy of the site on the same Mac (http://localhost:8123). Each step keeps a picture.
/// YouTube may refuse to play to a Mac in a data centre ("confirm you're not a bot"): what needs a playing programme is then
/// said to be skipped, not passed.
final class OGTVTests: XCTestCase {
    private let app = XCUIApplication()
    private var site = ProcessInfo.processInfo.environment["OGTV_SITE"] ?? "http://localhost:8123"

    override func setUp() {
        continueAfterFailure = true
        XCUIDevice.shared.orientation = .portrait
    }

    private func launch(site s: String? = nil, opening: Bool = false) {
        app.launchArguments = ["-site", s ?? site, "-probe", "1", "-consent", "1", "-opening", opening ? "YES" : "NO"]
        app.launch()
    }

    private func shot(_ name: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    private var probe: XCUIElement { app.staticTexts["probe"] }
    private func state() -> [String: Any] {
        guard probe.waitForExistence(timeout: 10), let d = probe.label.data(using: .utf8) else { return [:] }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] ?? [:]
    }
    @discardableResult private func wait(_ seconds: Double, _ what: ([String: Any]) -> Bool) -> Bool {
        let end = Date().addingTimeInterval(seconds)
        while Date() < end { if what(state()) { return true }; Thread.sleep(forTimeInterval: 0.4) }
        return false
    }
    private func playing(_ s: [String: Any]) -> Bool { s["state"] as? Int == 1 && (s["t"] as? Double ?? 0) > 0 }
    private func note(_ s: String) { print("OGTV-NOTE \(name): \(s)"); XCTContext.runActivity(named: s) { _ in } }

    func test1Opening() {
        launch(opening: true)
        for (i, t) in [0.6, 1.2, 1.5].enumerated() { Thread.sleep(forTimeInterval: t); shot("opening-\(i + 1)") }
        XCTAssertTrue(wait(40) { $0["started"] as? Bool == true }, "the console comes up after the opening: \(state())")
        shot("console-first")
        Thread.sleep(forTimeInterval: 6)
        shot("console")
        let s = state()
        note("state \(s)")
        XCTAssertEqual(s["muted"] as? Bool, true, "opens muted")
        XCTAssertEqual(s["look"] as? String, "console")
        XCTAssertEqual(s["tip"] as? Bool, false, "no Add to Home Screen tip in the app")
        XCTAssertEqual((s["errs"] as? [String])?.count ?? 0, 0, "no page errors")
    }

    func test2SoundAndRefresh() throws {
        launch()
        XCTAssertTrue(wait(40) { $0["started"] as? Bool == true })
        Thread.sleep(forTimeInterval: 5)
        let plays = wait(25, playing)
        note(plays ? "YouTube plays here: \(state())" : "YouTube does not play here: \(state())")
        shot(plays ? "playing" : "not-playing")
        // the refresh: a short pull glides back, a full one loads OGTV again
        let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.22))
        from.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.29)), withVelocity: 300, thenHoldForDuration: 0.1)
        Thread.sleep(forTimeInterval: 1.2)
        XCTAssertEqual(state()["pull"] as? Int, 0, "a short pull is back where it was")
        let before = state()["started"] as? Bool
        from.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.62)), withVelocity: 500, thenHoldForDuration: 0.6)
        var seen = false
        for i in 0..<8 { if i < 3 { shot("refresh-\(i + 1)") }; if state()["started"] as? Bool != true { seen = true }; Thread.sleep(forTimeInterval: 0.25) }
        note("refresh: started before \(String(describing: before)), went away \(seen)")
        XCTAssertTrue(seen, "a full pull loads OGTV again")
        XCTAssertTrue(wait(30) { $0["started"] as? Bool == true })
        Thread.sleep(forTimeInterval: 2)
        shot("after-refresh")
        if plays {
            let sound = app.webViews.buttons["Sound on"].firstMatch
            if sound.waitForExistence(timeout: 5) { sound.tap() }
            XCTAssertTrue(wait(8) { $0["muted"] as? Bool == false }, "the speaker turns the sound on: \(state())")
        }
    }

    func test3Sideways() {
        launch()
        XCTAssertTrue(wait(40) { $0["started"] as? Bool == true })
        XCUIDevice.shared.orientation = .landscapeLeft
        XCTAssertTrue(wait(10) { $0["look"] as? String == "full" }, "sideways is full screen: \(state())")
        Thread.sleep(forTimeInterval: 3)
        shot("sideways-retro")
        let n = state()["n"] as? Int
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.55, dy: 0.45)).press(forDuration: 0.03, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.45)), withVelocity: 1200, thenHoldForDuration: 0)
        XCTAssertTrue(wait(6) { $0["n"] as? Int != n }, "a swipe across changes channel")
        Thread.sleep(forTimeInterval: 2)
        shot("sideways-next")
        XCUIDevice.shared.orientation = .portrait
        XCTAssertTrue(wait(10) { $0["look"] as? String == "console" }, "upright is the console")
        Thread.sleep(forTimeInterval: 2)
        // the full-screen button turns the picture by itself, with the iPhone still upright
        app.webViews.buttons["Full screen"].firstMatch.tap()
        XCTAssertTrue(wait(8) { $0["look"] as? String == "full" }, "the button turns the picture: \(state())")
        Thread.sleep(forTimeInterval: 3)
        shot("button-fullscreen")
    }

    func test4OutOfSight() throws {
        launch()
        XCTAssertTrue(wait(40) { $0["started"] as? Bool == true })
        guard wait(40, playing) else { note("SKIPPED out of sight: YouTube does not play here"); throw XCTSkip("YouTube does not play to this Mac") }
        let sound = app.webViews.buttons["Sound on"].firstMatch
        if sound.waitForExistence(timeout: 5) { sound.tap() }
        XCTAssertTrue(wait(8) { $0["muted"] as? Bool == false })
        Thread.sleep(forTimeInterval: 2)
        let t0 = state()["t"] as? Double ?? 0
        XCUIDevice.shared.press(.home)
        Thread.sleep(forTimeInterval: 20)
        app.activate()
        _ = probe.waitForExistence(timeout: 10)
        let away = probe.value as? String ?? ""
        note("before \(t0), out of sight: \(away)")
        let times = away.split(separator: " ").compactMap { Double($0.split(separator: "@").last ?? "") }
        let moved = (times.max() ?? 0) - (times.min() ?? 0)
        #if HOME
        XCTAssertGreaterThan(moved, 10, "OGTV Home plays on out of sight")
        #else
        XCTAssertLessThan(moved, 1.5, "OGTV pauses out of sight")
        #endif
        XCTAssertTrue(wait(20, playing), "back in front it plays: \(state())")
        shot("back")
    }

    func test5NoInternet() {
        launch(site: "http://localhost:9")
        Thread.sleep(forTimeInterval: 3)
        XCTAssertTrue(app.buttons["Try again"].waitForExistence(timeout: 10), "the no-signal set")
        shot("offline")
        XCUIDevice.shared.orientation = .landscapeLeft
        Thread.sleep(forTimeInterval: 2)
        shot("offline-sideways")
        XCUIDevice.shared.orientation = .portrait
    }

    func test6Pages() {
        launch()
        XCTAssertTrue(wait(40) { $0["started"] as? Bool == true })
        Thread.sleep(forTimeInterval: 4)
        app.webViews.buttons["Programme guide"].firstMatch.tap()
        Thread.sleep(forTimeInterval: 2)
        shot("guide")
        app.webViews.buttons["Back to OGTV"].firstMatch.tap()
        Thread.sleep(forTimeInterval: 1)
        app.webViews.buttons["About"].firstMatch.tap()
        Thread.sleep(forTimeInterval: 2)
        shot("about")
        app.webViews.buttons["Back to OGTV"].firstMatch.tap()
        Thread.sleep(forTimeInterval: 1)
        app.webViews.buttons["Share this channel"].firstMatch.tap()
        Thread.sleep(forTimeInterval: 3)
        shot("share")
    }
}
