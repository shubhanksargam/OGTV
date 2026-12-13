import AVFoundation
import MediaPlayer
import UIKit

/// What the page asks of the iPhone, and what it is told of it: haptics for knobs, the record and the keys, the record's small
/// tick, the iPhone's own volume as the retro set's Volume knob, the share sheet, full screen by turning the picture, the
/// screen kept on while a channel plays, and the channel watched last on the app's icon.
final class Phone {
    private unowned let root: RootViewController
    private(set) var playing = false
    private(set) var muted = true
    private var started = false
    private var shortcutFor = ""
    private var edgesSaid = ""

    private let pick = UIImpactFeedbackGenerator(style: .medium)
    private let light = UISelectionFeedbackGenerator()
    private var pickedAt = Date.distantPast
    private var tick: SystemSoundID = 0 // the record's tick: iOS keeps it quiet when the iPhone is on silent
    private var volumeView: MPVolumeView?
    private var volumeWatch: NSKeyValueObservation?
    private var volumeHide: DispatchWorkItem?
    private var outputChangedAt = Date.distantPast

    init(_ root: RootViewController) {
        self.root = root
        if let u = Bundle.main.url(forResource: "rec_tick", withExtension: "wav") { AudioServicesCreateSystemSoundID(u as CFURL, &tick) }
        // The opening's chime mixes with whatever is playing, and is quiet when the iPhone is on silent. The channel's own sound is
        // WebKit's, which asks for the speaker itself once the sound is turned on
        sessionOn()
        // The page's knob follows the iPhone's volume, and turned up it ends a mute, unless (quiet) OGTV is out of sight, or the number
        // changed by itself as headphones or a speaker came or went, each with a volume of its own. Told a moment later, so that
        // such a change of output is known by then
        volumeWatch = AVAudioSession.sharedInstance().observe(\.outputVolume, options: [.new]) { [weak self] _, _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { self?.tellVolume() }
        }
        NotificationCenter.default.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] n in
            let why = (n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt).flatMap(AVAudioSession.RouteChangeReason.init)
            if why == .newDeviceAvailable || why == .oldDeviceUnavailable { self?.outputChangedAt = Date() }
        }
    }

    private func tellVolume() {
        let v = Int((AVAudioSession.sharedInstance().outputVolume * 100).rounded())
        let quiet = UIApplication.shared.applicationState == .background || Date().timeIntervalSince(outputChangedAt) < 1.5
        root.js("window.ogtv&&ogtv.sysVol&&ogtv.sysVol(\(v),\(quiet))")
    }

    private func sessionOn() {
        let s = AVAudioSession.sharedInstance()
        try? s.setCategory(.ambient, options: [.mixWithOthers])
        try? s.setActive(true)
    }

    func inSight() { sessionOn() }

    // ---------- The page's messages ----------

    func message(_ s: String) {
        guard let d = s.data(using: .utf8), let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { return }
        switch o["t"] as? String {
        case "state":
            started = o["started"] as? Bool ?? false
            playing = o["playing"] as? Bool ?? false
            muted = o["muted"] as? Bool ?? false
            UIApplication.shared.isIdleTimerDisabled = playing // the screen stays on while a channel plays
            lastChannel(slug: o["slug"] as? String ?? "", name: o["name"] as? String ?? "")
        case "haptic": haptic(o["k"] as? String ?? "", quiet: o["quiet"] as? Bool ?? false)
        case "full": root.full(o["on"] as? Bool ?? false)
        case "share": share(url: o["url"] as? String ?? "", title: o["title"] as? String ?? "")
        case "vol": setVolume(o["v"] as? Int ?? 0)
        case "set":
            let on = o["v"] as? Bool ?? true
            if o["k"] as? String == "opening" { OGTV.opening = on }
            if o["k"] as? String == "bg" { OGTV.background = on }
        default: break
        }
    }

    /// The page has loaded: it is told what the app is, and the iPhone's volume
    func pageLoaded() {
        let info: [String: Any] = ["ver": OGTV.version, "home": OGTV.home, "ios": true, "opening": OGTV.opening, "bg": OGTV.flag("bg"),
                                   "vol": Int((AVAudioSession.sharedInstance().outputVolume * 100).rounded())]
        if let d = try? JSONSerialization.data(withJSONObject: info), let s = String(data: d, encoding: .utf8) { root.js("window.ogtv&&ogtv.app&&ogtv.app(\(s))") }
        if !edgesSaid.isEmpty { root.js("window.ogtv&&ogtv.edges&&ogtv.edges(\(edgesSaid))") }
    }

    /// Sideways, where iOS's own swipes begin (the home indicator's at the foot, the notifications' at the top): the page leaves
    /// a swipe in from there alone, so it changes neither channel nor volume
    func edges(wide: Bool) {
        let s = wide ? "{l:0,t:24,r:0,b:28}" : "{l:0,t:0,r:0,b:0}"
        if s != edgesSaid { edgesSaid = s; root.js("window.ogtv&&ogtv.edges&&ogtv.edges(\(s))") }
    }

    private func haptic(_ k: String, quiet: Bool) {
        if k == "tune" && Date().timeIntervalSince(pickedAt) < 0.4 { return } // the disc picked was felt already; the tune it makes isn't felt twice
        if k == "select" { pickedAt = Date() }
        if k == "tune" || k == "select" { pick.impactOccurred(); pick.prepare() } else { light.selectionChanged(); light.prepare() }
        if k == "notch" && !quiet && tick != 0 { AudioServicesPlaySystemSound(tick) }
    }

    // ---------- Volume, sharing, the last channel ----------

    // iOS moves its volume only by its own slider: one is kept off the screen for the moment it is needed (while it is in the
    // window iOS doesn't show its volume bar for the side buttons)
    private func setVolume(_ v: Int) {
        let mv = volumeView ?? MPVolumeView(frame: CGRect(x: -400, y: -400, width: 200, height: 40))
        if volumeView == nil { volumeView = mv; root.view.addSubview(mv) }
        volumeHide?.cancel()
        let hide = DispatchWorkItem { [weak self] in self?.volumeView?.removeFromSuperview(); self?.volumeView = nil }
        volumeHide = hide
        DispatchQueue.main.asyncAfter(deadline: .now() + 2, execute: hide)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.02) {
            (mv.subviews.first { $0 is UISlider } as? UISlider)?.value = Float(max(0, min(100, v))) / 100
        }
    }

    private func share(url: String, title: String) {
        guard let u = URL(string: url), u.host == OGTV.host, root.presentedViewController == nil else { return }
        root.present(UIActivityViewController(activityItems: title.isEmpty ? [u] : [title, u], applicationActivities: nil), animated: true)
    }

    private func lastChannel(slug: String, name: String) {
        guard started, slug != shortcutFor, OGTV.channel(slug: slug) != nil, !["latest-mix", "just-news"].contains(slug) else { return }
        shortcutFor = slug
        UIApplication.shared.shortcutItems = [UIApplicationShortcutItem(type: slug, localizedTitle: name, localizedSubtitle: "Watched last", icon: UIApplicationShortcutIcon(systemImageName: "clock.arrow.circlepath"))]
    }
}
