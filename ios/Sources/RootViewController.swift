import UIKit
import WebKit

/// OGTV: the live site in one web view. The page keeps the schedule, the player and the look; this plays the opening over it,
/// shows the no-signal set while there is no internet, and joins the page to the iPhone (Phone: haptics, volume, sharing).
///
/// Upright the page is its console, between the status bar and the home indicator; sideways, full screen, edge to edge.
/// Out of sight the App Store's OGTV pauses, as YouTube's policies ask, and rejoins its channel live when it is back.
/// OGTV Home, for the owner's own iPhones, plays its sound on.
final class RootViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private(set) var web: WKWebView!
    private lazy var offline = OfflineView { [weak self] in self?.retry() }
    private lazy var phone = Phone(self)
    private var intro: IntroView?
    private var channel: String?
    private var failed = false
    private var retryIn = RootViewController.retryFirst
    private var retryTimer: Timer?
    private var tellTimer: Timer?
    private var pollTimer: Timer?
    private var paused = false // the page was paused by the app (it went out of sight)
    private var forced: Forced?
    private enum Forced { case sideways, upright }

    static let retryFirst: TimeInterval = 3, retryMost: TimeInterval = 60

    init(channel: String?) {
        self.channel = channel
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError() }

    // ---------- The page ----------

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = OGTV.ground
        let c = WKWebViewConfiguration()
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = [] // the channel plays at once (muted until its speaker button)
        // Safari's own words in the user agent, so YouTube treats the app as Safari on an iPhone, and OGTV's for the page
        let os = UIDevice.current.systemVersion
        c.applicationNameForUserAgent = "Version/\(os) Mobile/15E148 Safari/604.1 OGTV-iOS/\(OGTV.version) OGTV-NativeIntro/1"
        c.userContentController.addUserScript(WKUserScript(source: Scripts.page, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        c.userContentController.add(self, name: "ogtv")
        #if HOME
        c.userContentController.addUserScript(WKUserScript(source: Scripts.noLabels, injectionTime: .atDocumentStart, forMainFrameOnly: false))
        if OGTV.background { c.userContentController.addUserScript(WKUserScript(source: Scripts.keepPlaying, injectionTime: .atDocumentStart, forMainFrameOnly: false)) }
        c.userContentController.add(self, name: "ogtvMedia")
        #endif
        #if DEBUG
        Probe.prepare(c.userContentController)
        #endif

        web = WKWebView(frame: view.bounds, configuration: c)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = OGTV.ground
        web.underPageBackgroundColor = OGTV.ground
        web.allowsLinkPreview = false
        web.allowsBackForwardNavigationGestures = false
        web.scrollView.contentInsetAdjustmentBehavior = .never // the page has its own place between the bars (viewDidLayoutSubviews)
        web.scrollView.bounces = false // a pull down is the page's own (its pull to refresh)
        web.scrollView.showsVerticalScrollIndicator = false
        web.scrollView.showsHorizontalScrollIndicator = false
        web.scrollView.decelerationRate = .normal
        #if DEBUG
        if #available(iOS 16.4, *) { web.isInspectable = true }
        #endif
        view.addSubview(web)

        if OGTV.opening {
            let i = IntroView(portrait: view.bounds.height >= view.bounds.width)
            i.onHandOver = { [weak self] in self?.tellPage() }
            i.onDone = { [weak self] in self?.introDone() }
            intro = i
            view.addSubview(i)
        }
        view.addSubview(offline)
        _ = phone
        load()
        if intro != nil { pollPage() } else { tellPage() }

        UIDevice.current.beginGeneratingDeviceOrientationNotifications()
        NotificationCenter.default.addObserver(self, selector: #selector(turned), name: UIDevice.orientationDidChangeNotification, object: nil)
        #if DEBUG
        Probe.show(in: self)
        #endif
    }

    private func load() { web.load(URLRequest(url: OGTV.address(channel: channel))) }

    /// A channel's link or shortcut while OGTV is open: that channel
    func open(channel c: String) {
        channel = c
        load()
    }

    func js(_ code: String) { web.evaluateJavaScript(code, completionHandler: nil) }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? String else { return }
        if message.name == "ogtv" {
            // Only ogtv.co.in's own page, never a frame inside it
            guard message.frameInfo.isMainFrame, let u = message.frameInfo.request.url, OGTV.isSite(u) else { return }
            phone.message(body)
            return
        }
        #if HOME
        if body == "here" { playerFrame = message.frameInfo } // YouTube's frame has loaded
        if ["chup", "chdown"].contains(body) { js("window.ogtv&&ogtv.remote('\(body)')") } // the lock screen's next and previous
        #endif
    }

    // ---------- The opening ----------

    // Whether the first programme is playing under the opening, which OGTV holds for (ogtv.ready)
    private func pollPage() {
        pollTimer = .scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] t in
            guard let self, self.intro != nil else { return t.invalidate() }
            self.web.evaluateJavaScript("!!(window.ogtv&&ogtv.ready&&ogtv.ready())") { [weak self] r, _ in if r as? Bool == true { self?.intro?.pictureUp() } }
        }
    }

    private func introDone() {
        intro?.removeFromSuperview()
        intro = nil
        pollTimer?.invalidate()
        tellPage()
        setNeedsStatusBarAppearanceUpdate()
    }

    // The opening is over (or about to be, or there is none): the console comes up. Said until the page answers, as it may not
    // have loaded yet
    private func tellPage() {
        tellTimer?.invalidate()
        let ask = { [weak self] (t: Timer?) in
            guard let self else { t?.invalidate(); return }
            self.web.evaluateJavaScript("window.ogtv&&ogtv.introDone?(ogtv.introDone(),true):false") { r, _ in if r as? Bool == true { t?.invalidate() } }
        }
        ask(nil)
        tellTimer = .scheduledTimer(withTimeInterval: 0.3, repeats: true) { ask($0) }
    }

    // ---------- In sight, out of sight ----------

    /// Another app in front, or the iPhone locked. OGTV pauses; OGTV Home plays on while it has sound to play
    func outOfSight() {
        intro?.skip()
        #if HOME
        if OGTV.background && phone.playing && !phone.muted {
            // iOS pauses the video now; its frame starts it again (Scripts.keepPlaying), and is asked to from here too, while iOS
            // still lets the app run
            let task = UIApplication.shared.beginBackgroundTask()
            for t in [0.3, 0.8, 1.6, 3, 5, 7] { DispatchQueue.main.asyncAfter(deadline: .now() + t) { [weak self] in self?.keepOn() } }
            DispatchQueue.main.asyncAfter(deadline: .now() + 9) { UIApplication.shared.endBackgroundTask(task) }
            return
        }
        #endif
        paused = true
        let task = UIApplication.shared.beginBackgroundTask()
        web.evaluateJavaScript("window.ogtv&&ogtv.pause()") { _, _ in UIApplication.shared.endBackgroundTask(task) }
    }

    #if HOME
    private var playerFrame: WKFrameInfo? // OGTV Home: YouTube's frame, as it said when it loaded
    private func keepOn() {
        guard UIApplication.shared.applicationState == .background, let f = playerFrame else { return }
        web.evaluateJavaScript("window.ogtvOn&&ogtvOn()", in: f, in: .page, completionHandler: nil)
    }
    #endif

    /// Back: the programme is rejoined where it is now, as on TV
    func inSight() {
        phone.inSight()
        if paused { js("window.ogtv&&ogtv.resume()") }
        paused = false
        if failed { retry() }
    }

    // ---------- Loading, and no signal ----------

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        failed = false
        offline.show(false)
        retryIn = Self.retryFirst
        if intro == nil { tellPage() } // a page loaded after the opening is told it is over, or it would wait for one that has played
        phone.pageLoaded()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { lost(error) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { lost(error) }

    private func lost(_ error: Error) {
        let e = error as NSError
        if e.domain == NSURLErrorDomain && e.code == NSURLErrorCancelled { return } // another address was opened meanwhile
        if e.domain == "WebKitErrorDomain" && e.code == 102 { return } // a link kept from the page (leave)
        intro?.skip()
        failed = true
        offline.show(true, nextTry: retryIn) // it counts down to the next try
        retryTimer?.invalidate()
        retryTimer = .scheduledTimer(withTimeInterval: retryIn, repeats: false) { [weak self] _ in self?.retry() }
        retryIn = min(retryIn * 2, Self.retryMost)
    }

    // The no-signal screen stays up while a try is made, saying so; the page coming in takes it away (didFinish)
    private func retry() {
        retryTimer?.invalidate()
        if !offline.isHidden { offline.trying() }
        load()
    }

    // iOS ended the page's process (memory): again, rather than an empty screen
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }

    // A channel's page opens as OGTV on that channel; anything else (the Terms, a credit's link) in Safari, so the programme plays on
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = action.request.url, action.targetFrame?.isMainFrame != false else { return decisionHandler(.allow) } // frames inside the page are YouTube's
        decisionHandler(leave(u, newWindow: action.targetFrame == nil) ? .cancel : .allow)
    }
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? { nil }

    private func leave(_ u: URL, newWindow: Bool) -> Bool {
        if u.scheme == "about" || u.scheme == "blob" { return false }
        let asApp = URLComponents(url: u, resolvingAgainstBaseURL: false)?.queryItems?.contains { $0.name == "app" && $0.value == "phone" } == true
        if OGTV.isSite(u) && asApp && !newWindow { return false }
        if let c = OGTV.channel(u) { open(channel: c); return true }
        UIApplication.shared.open(u)
        return true
    }

    // ---------- Upright and sideways ----------

    private var wide: Bool { view.bounds.width > view.bounds.height }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let s = view.safeAreaInsets
        web.frame = wide ? view.bounds : view.bounds.inset(by: UIEdgeInsets(top: s.top, left: 0, bottom: s.bottom, right: 0))
        offline.frame = view.bounds
        intro?.frame = view.bounds
        phone.edges(wide: wide)
    }

    override func viewWillTransition(to size: CGSize, with coordinator: UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to: size, with: coordinator)
        if let i = intro, i.portrait != (size.height >= size.width) { i.skip() } // turned mid-opening
        setNeedsStatusBarAppearanceUpdate()
        setNeedsUpdateOfHomeIndicatorAutoHidden()
        setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
        // The page changes its look on "resize", which WebKit can send while the turn is still under way, before the page has its new
        // shape, and not again: it then stayed the upright console, sideways (seen in the tests, 13 Dec 2026). So it is told again
        // once the turn is over, and a moment later; with nothing changed, the page does nothing
        coordinator.animate(alongsideTransition: nil) { [weak self] _ in
            for t in [0, 0.35, 1.2] { DispatchQueue.main.asyncAfter(deadline: .now() + t) { self?.js("window.dispatchEvent(new Event('resize'))") } }
        }
    }

    override var prefersStatusBarHidden: Bool { intro != nil || wide }
    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    override var prefersHomeIndicatorAutoHidden: Bool { wide }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { wide ? [.top, .bottom] : [] } // a swipe from the edge shows the indicator first: OGTV isn't left by accident mid-swipe

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        switch forced {
        case .sideways: return .landscape
        case .upright: return .portrait
        case nil: return [.portrait, .landscape]
        }
    }

    /// The page's full-screen button turns the picture sideways at once (and leaving it, upright); once the iPhone itself is held
    /// that way, its own turning takes over again (unless its rotation is locked, when it reports no turns)
    func full(_ on: Bool) {
        forced = on ? .sideways : .upright
        setNeedsUpdateOfSupportedInterfaceOrientations()
        view.window?.windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: on ? .landscapeRight : .portrait)) { _ in }
        if !on && UIDevice.current.orientation == .portrait { DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [weak self] in self?.turned() } }
    }

    @objc private func turned() {
        let o = UIDevice.current.orientation
        guard (forced == .sideways && o.isLandscape) || (forced == .upright && o == .portrait) else { return }
        forced = nil
        setNeedsUpdateOfSupportedInterfaceOrientations()
    }
}
