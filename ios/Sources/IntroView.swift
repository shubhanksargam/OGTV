import AVFoundation
import UIKit

/// The opening, as the Android app has it (android/…/IntroView.kt, the same clips and timings): out of the black OGTV forms; it
/// holds, drifting very slowly nearer, while the first programme starts playing silently underneath; the play mark appears in the
/// O; and the website's iris, a soft-edged circle with a lit edge, opens from it onto the console as the chime sounds. A tap goes
/// straight on. The clip fills the screen at its own shape, cropped at the edges.
final class IntroView: UIView {
    let portrait: Bool
    var onHandOver: (() -> Void)? // the console starts coming up under the clip
    var onDone: (() -> Void)?

    private let stage = UIView()
    private let clip = AVPlayerLayer()
    private let player: AVPlayer?
    private var chime: AVAudioPlayer?
    private var link: CADisplayLink?
    private var readyWatch: NSKeyValueObservation?
    private let began = CACurrentMediaTime()
    private var driftAt: CFTimeInterval = 0
    private var pictureAt: CFTimeInterval = 0
    private var irisAt: CFTimeInterval = 0
    private var jumped = false, handed = false, finished = false

    private let hole = CAGradientLayer(), glow = CAGradientLayer(), edge = CAShapeLayer()

    // In the clip's time, seconds (scripts/render-tv-intro.mjs; see IntroView.kt). Before `skip` the clip is only dark; OGTV has
    // formed by `formed`; the play mark comes from `mark`, and its press, left out, would begin just after `open`
    private static let skip = 0.55, formed = 1.9, hold = 3.0, cap = 14.0, mark = 22.383, open = 23.3, hand = open - 0.35
    private static let clear: CFTimeInterval = 0.8 // OGTV holds on a little after the picture starts: YouTube shows its title at first
    private static let irisY: CGFloat = 0.46, feather: CGFloat = 90

    init(portrait: Bool) {
        self.portrait = portrait
        player = Bundle.main.url(forResource: portrait ? "ogtv_intro_portrait" : "ogtv_intro", withExtension: "mp4").map { AVPlayer(url: $0) }
        super.init(frame: .zero)
        backgroundColor = .black
        isAccessibilityElement = true
        accessibilityLabel = "OGTV"
        stage.alpha = 0
        addSubview(stage)
        clip.player = player
        clip.videoGravity = .resizeAspectFill
        stage.layer.addSublayer(clip)
        addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(hurry)))
        if let u = Bundle.main.url(forResource: "ogtv_chime", withExtension: "m4a") { chime = try? AVAudioPlayer(contentsOf: u); chime?.prepareToPlay() }
        guard let p = player else { DispatchQueue.main.async { self.finish() }; return }
        p.isMuted = true // the clip has no sound of its own; the iPhone's other sound plays on
        p.preventsDisplaySleepDuringVideoPlayback = true
        p.actionAtItemEnd = .pause
        readyWatch = clip.observe(\.isReadyForDisplay, options: [.new]) { [weak self] l, _ in
            if l.isReadyForDisplay { DispatchQueue.main.async { self?.up() } }
        }
        p.seek(to: Self.time(Self.skip), toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in DispatchQueue.main.async { if self?.finished == false { p.play() } } }
        let l = CADisplayLink(target: self, selector: #selector(step))
        l.add(to: .main, forMode: .common)
        link = l
    }
    required init?(coder: NSCoder) { fatalError() }

    private static func time(_ s: Double) -> CMTime { CMTime(seconds: s, preferredTimescale: 600) }

    // The clip's first frame is in: up out of the black
    private func up() {
        readyWatch = nil
        UIView.animate(withDuration: 0.42, delay: 0, options: .curveEaseOut) { self.stage.alpha = 1 }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        stage.bounds = bounds // its scale is the drift's
        stage.center = CGPoint(x: bounds.midX, y: bounds.midY)
        CATransaction.begin(); CATransaction.setDisableActions(true)
        clip.frame = stage.bounds
        for l in [hole, glow, edge] as [CALayer] { l.frame = bounds }
        CATransaction.commit()
    }

    /// The page's first programme is playing under the opening: it can go on
    func pictureUp() { if pictureAt == 0 { pictureAt = CACurrentMediaTime() } }

    @objc private func hurry() { jump() }

    /// Ends the opening at once (OGTV left, the iPhone turned, or no internet)
    func skip() { finish() }

    private func jump() {
        guard !jumped, !finished, let p = player else { return }
        jumped = true
        p.seek(to: Self.time(Self.mark), toleranceBefore: .zero, toleranceAfter: .zero) { _ in p.play() }
    }

    @objc private func step() {
        guard !finished, let p = player else { return }
        let now = CACurrentMediaTime()
        if irisAt > 0 { return iris((now - irisAt - 0.1) / 1.5) }
        let t = p.currentTime().seconds
        if driftAt == 0 && t >= Self.formed { driftAt = now }
        if driftAt > 0 { // OGTV formed: towards the viewer, very slowly, while it waits (still, it would look stuck)
            let s = 1 + 0.035 * min(1, (now - driftAt) / (Self.cap - Self.formed))
            stage.transform = CGAffineTransform(scaleX: s, y: s)
        }
        let clear = pictureAt > 0 && now - pictureAt >= Self.clear
        if !jumped && ((t >= Self.hold && clear) || t >= Self.cap || now - began > Self.cap + 3) { jump() }
        if jumped && !handed && t >= Self.hand { handed = true; onHandOver?() }
        if jumped && t >= Self.open { openIris() }
        if now - began > 25 { finish() } // never stuck, whatever the clip does
    }

    private func openIris() {
        guard irisAt == 0 else { return }
        irisAt = CACurrentMediaTime()
        player?.pause()
        chime?.play()
        if !handed { handed = true; onHandOver?() }
        backgroundColor = .clear
        for g in [hole, glow] { g.type = .radial; g.frame = bounds; g.startPoint = CGPoint(x: 0.5, y: Self.irisY) }
        hole.colors = [UIColor.clear, .clear, .black, .black].map(\.cgColor)
        hole.locations = [0, 0, 0, 1]
        glow.colors = [UIColor.clear, UIColor(red: 0.47, green: 0.82, blue: 1, alpha: 0.3), UIColor(red: 0.95, green: 0.63, blue: 0.24, alpha: 0.45), .clear].map(\.cgColor)
        edge.fillColor = nil
        edge.strokeColor = UIColor(red: 1, green: 0.925, blue: 0.82, alpha: 0.9).cgColor
        edge.lineWidth = 1.5
        edge.frame = bounds
        glow.opacity = 0; edge.opacity = 0
        holder.frame = bounds // the stage is scaled by its drift: the hole is cut in a view of the screen's own size round it
        insertSubview(holder, at: 0)
        holder.addSubview(stage)
        holder.layer.mask = hole
        layer.addSublayer(glow)
        layer.addSublayer(edge)
        iris(0)
    }
    private let holder = UIView()

    // The hole grows to 66% of the screen's longer side on the website's curve, its edge lit, the clip's last frame fading round it
    private func iris(_ at: Double) {
        let t = max(0, min(1, at))
        let k = CGFloat(Self.ease(t))
        let full = 0.66 * max(bounds.width, bounds.height)
        let inner = -Self.feather + (full + Self.feather) * k, outer = inner + Self.feather
        let reach = full + 60 // the gradients' radius
        let end = CGPoint(x: 0.5 + reach / max(1, bounds.width), y: Self.irisY + reach / max(1, bounds.height))
        let lit = t < 0.12 ? t / 0.12 : t < 0.7 ? 1 - 0.2 * (t - 0.12) / 0.58 : 0.8 * (1 - (t - 0.7) / 0.3)
        let r = full * k
        CATransaction.begin(); CATransaction.setDisableActions(true)
        hole.endPoint = end; glow.endPoint = end
        hole.locations = [0, NSNumber(value: Double(max(0, inner) / reach)), NSNumber(value: Double(max(0.0001, outer) / reach)), 1]
        glow.locations = [max(0, r - 28), max(0, r - 1), r + 1, r + 28].map { NSNumber(value: Double($0 / reach)) }
        glow.opacity = Float(lit); edge.opacity = r > 1 ? Float(lit) : 0
        edge.path = UIBezierPath(arcCenter: CGPoint(x: bounds.midX, y: bounds.height * Self.irisY), radius: max(0.5, r), startAngle: 0, endAngle: 2 * .pi, clockwise: true).cgPath
        CATransaction.commit()
        stage.alpha = 1 - 0.85 * k
        if t >= 1 { finish() }
    }

    // cubic-bezier(.6,0,.2,1), the website's
    private static func ease(_ x: Double) -> Double {
        func b(_ a: Double, _ c: Double, _ s: Double) -> Double { 3 * a * s * (1 - s) * (1 - s) + 3 * c * s * s * (1 - s) + s * s * s }
        var lo = 0.0, hi = 1.0
        for _ in 0..<24 { let m = (lo + hi) / 2; if b(0.6, 0.2, m) < x { lo = m } else { hi = m } }
        return b(0, 1, (lo + hi) / 2)
    }

    private func finish() {
        guard !finished else { return }
        finished = true
        link?.invalidate(); link = nil
        player?.pause()
        isHidden = true
        onDone?()
    }
}
