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

    override func tearDown() {
        XCUIDevice.shared.orientation = .portrait
        app.terminate()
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
        for i in 1...9 { shot("opening-\(i)"); Thread.sleep(forTimeInterval: 0.7) }
        let up = wait(90) { $0["started"] as? Bool == true }
        for i in 1...6 { shot("opening-iris-\(i)") }
        XCTAssertTrue(up, "the console comes up after the opening: \(state())")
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
        XCTAssertTrue(wait(90) { $0["started"] as? Bool == true })
        Thread.sleep(forTimeInterval: 5)
        let plays = wait(25, playing)
        note(plays ? "YouTube plays here" : "YouTube does not play here")
        for _ in 0..<4 { note("YouTube says: \((state()["youtube"] as? [String: Any] ?? [:]).map { "\($0.key)=\($0.value)" }.sorted().joined(separator: " | "))"); Thread.sleep(forTimeInterval: 3) }
        shot(plays ? "playing" : "not-playing")
        // the refresh: a short pull glides back, a full one loads OGTV again
        let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.22))
        from.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3)), withVelocity: 150, thenHoldForDuration: 0.5)
        Thread.sleep(forTimeInterval: 1.5)
        let s1 = state(), load = s1["load"] as? Double ?? 0
        note("short pull: far \(s1["far"] ?? "-"), touches \(s1["touch"] ?? "-")")
        XCTAssertGreaterThan(s1["far"] as? Int ?? 0, 5, "the console follows the finger")
        XCTAssertEqual(s1["pull"] as? Int, 0, "a short pull is back where it was")
        XCTAssertEqual(state()["load"] as? Double, load, "a short pull doesn't load OGTV again")
        from.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.62)), withVelocity: 500, thenHoldForDuration: 0.6)
        for i in 1...4 { shot("refresh-\(i)") }
        XCTAssertTrue(wait(30) { ($0["load"] as? Double ?? load) > load }, "a full pull loads OGTV again: \(state())")
        XCTAssertTrue(wait(60) { $0["started"] as? Bool == true })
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
        XCTAssertTrue(wait(90) { $0["started"] as? Bool == true })
        XCUIDevice.shared.orientation = .landscapeLeft
        XCTAssertTrue(wait(30) { $0["look"] as? String == "full" }, "sideways is full screen: \(state())")
        Thread.sleep(forTimeInterval: 3)
        shot("sideways-retro")
        let n = state()["n"] as? Int
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.55, dy: 0.45)).press(forDuration: 0.03, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.45)), withVelocity: 1200, thenHoldForDuration: 0)
        XCTAssertTrue(wait(15) { $0["n"] as? Int != n }, "a swipe across changes channel")
        Thread.sleep(forTimeInterval: 2)
        shot("sideways-next")
        XCUIDevice.shared.orientation = .portrait
        XCTAssertTrue(wait(30) { $0["look"] as? String == "console" }, "upright is the console")
        Thread.sleep(forTimeInterval: 2)
        // the full-screen button turns the picture by itself, with the iPhone still upright
        app.webViews.buttons["Full screen"].firstMatch.tap()
        XCTAssertTrue(wait(20) { $0["look"] as? String == "full" }, "the button turns the picture: \(state())")
        Thread.sleep(forTimeInterval: 3)
        shot("button-fullscreen")
    }

    /// The glide down from the top refreshes: five times upright, then sideways in full screen, which it comes back to
    func test2RefreshAgain() {
        launch()
        XCTAssertTrue(wait(90) { $0["started"] as? Bool == true })
        for i in 1...9 {
            if i == 6 { XCUIDevice.shared.orientation = .landscapeLeft; XCTAssertTrue(wait(30) { $0["look"] as? String == "full" }) }
            Thread.sleep(forTimeInterval: 2.5)
            let load = state()["load"] as? Double ?? 0, full = i >= 6
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: full ? 0.2 : 0.22)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: full ? 0.75 : 0.6)), withVelocity: 600, thenHoldForDuration: 0.5)
            if full { shot("refresh-sideways") }
            note("pull \(i): LOG \(state()["log"] ?? "-")")
            XCTAssertTrue(wait(30) { ($0["load"] as? Double ?? load) > load }, "pull \(i): age \(state()["age"] ?? "-"), load \(state()["load"] ?? "-") was \(load), LOG \(state()["log"] ?? "-")")
            XCTAssertTrue(wait(60) { $0["started"] as? Bool == true })
            if full { XCTAssertEqual(state()["look"] as? String, "full"); shot("refresh-sideways-after") }
        }
    }

    /// The sideways glide alone, quickly
    func test2Sideways() {
        launch()
        XCTAssertTrue(wait(90) { $0["started"] as? Bool == true })
        XCUIDevice.shared.orientation = .landscapeLeft
        XCTAssertTrue(wait(30) { $0["look"] as? String == "full" })
        for i in 1...3 {
            Thread.sleep(forTimeInterval: 3)
            let load = state()["load"] as? Double ?? 0
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.2)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.75)), withVelocity: 600, thenHoldForDuration: 0.5)
            let ok = wait(20) { ($0["load"] as? Double ?? load) > load }
            note("sideways \(i): \(ok ? "refreshed" : "NOT refreshed") LOG \(state()["log"] ?? "-")")
            XCTAssertTrue(ok)
        }
        shot("refresh-sideways")
    }

    /// Turned back and forth: the look follows every time
    func test3SidewaysAgain() {
        launch()
        XCTAssertTrue(wait(90) { $0["started"] as? Bool == true })
        for i in 1...5 {
            XCUIDevice.shared.orientation = .landscapeLeft
            XCTAssertTrue(wait(30) { $0["look"] as? String == "full" }, "turn \(i), sideways: \(state()["look"] ?? "-") \(state()["size"] ?? "-")")
            XCUIDevice.shared.orientation = .portrait
            XCTAssertTrue(wait(30) { $0["look"] as? String == "console" }, "turn \(i), upright: \(state()["look"] ?? "-") \(state()["size"] ?? "-")")
        }
    }

    /// Out of sight, with a player of our own standing in for YouTube's (UITests/standin), which pauses itself as YouTube's does
    /// when its page is hidden: OGTV is paused by then and plays again on return; OGTV Home plays on
    func test4OutOfSight() {
        launch(site: site + "/ios/UITests/standin")
        XCTAssertTrue(wait(60, playing), "the stand-in plays: \(state())")
        Thread.sleep(forTimeInterval: 3)
        let t0 = state()["t"] as? Double ?? 0
        XCUIDevice.shared.press(.home)
        Thread.sleep(forTimeInterval: 25)
        app.activate()
        _ = probe.waitForExistence(timeout: 20)
        let s = state(), away = probe.value as? String ?? "", t1 = s["t"] as? Double ?? 0
        note("before \(t0), back \(t1), asked \(s["asked"] ?? "-"), out of sight: \(away)")
        let times = away.split(separator: " ").compactMap { Double($0.split(separator: "@").last ?? "") }
        let moved = (times.max() ?? 0) - (times.min() ?? 0)
        #if HOME
        XCTAssertGreaterThan(moved, 10, "OGTV Home plays on out of sight")
        XCTAssertFalse((s["asked"] as? [String] ?? []).contains("pause"), "OGTV Home doesn't pause it")
        #else
        XCTAssertLessThan(moved, 1.5, "OGTV is paused out of sight")
        XCTAssertLessThan(t1 - t0, 12, "nothing of the 25 s out of sight was played")
        XCTAssertTrue((s["asked"] as? [String] ?? []).contains("pause"), "OGTV pauses it itself")
        #endif
        XCTAssertTrue(wait(20, playing), "back in front it plays: \(state())")
    }

    #if HOME
    func test4OutOfSightAgain() { for _ in 0..<4 { test4OutOfSight(); app.terminate() } }
    #endif

    func test5NoInternet() {
        launch(site: "http://localhost:8999") // nothing is there
        XCTAssertTrue(app.buttons["Try again"].waitForExistence(timeout: 40), "the no-signal set")
        shot("offline")
        XCUIDevice.shared.orientation = .landscapeLeft
        Thread.sleep(forTimeInterval: 2)
        shot("offline-sideways")
        XCUIDevice.shared.orientation = .portrait
    }

    func test6Pages() {
        launch()
        XCTAssertTrue(wait(90) { $0["started"] as? Bool == true })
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
