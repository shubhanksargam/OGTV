import UIKit

/// No internet: OGTV's own retro TV with no signal, as the Android app has it (android/…/OfflineView.kt, the same pictures, made
/// from the website by scripts/render-offline-art.mjs). In its tube the static plays as on a change of channel: snow that jumps
/// about, OGTV's ident faint in it, a band rolling down, now and then a tear, the scanlines and the dark edges. Beside or under
/// the set, NO SIGNAL in spaced gold, You're offline, and the time to the next try; Try again tries at once. It stays up while a
/// try is made, so nothing flickers, and the page coming in takes it away.
final class OfflineView: UIView {
    private let onRetry: () -> Void
    private let tube = Tube()
    private let glow = CAGradientLayer()
    private let set = UIImageView(image: OfflineView.picture("offline_set", "webp"))
    private let panel = UIStackView()
    private let count = UILabel()
    private var labels: [UILabel] = []
    private var nextAt: CFTimeInterval = 0 // when the app tries again by itself; 0 while a try is being made
    private var timer: Timer?

    // The set's picture, and where its tube lies in it (printed by scripts/render-offline-art.mjs)
    private static let aspect: CGFloat = 2184 / 1236
    private static let hole = (l: CGFloat(0.0546), t: CGFloat(0.0770), r: CGFloat(0.8005), b: CGFloat(0.8195))

    static func picture(_ name: String, _ ext: String) -> UIImage? {
        Bundle.main.url(forResource: name, withExtension: ext).flatMap { UIImage(contentsOfFile: $0.path) }
    }

    init(onRetry: @escaping () -> Void) {
        self.onRetry = onRetry
        super.init(frame: .zero)
        backgroundColor = OGTV.ground
        isHidden = true
        glow.type = .radial
        glow.colors = [UIColor(white: 0.83, alpha: 0.13), UIColor(white: 0.83, alpha: 0.05), .clear].map(\.cgColor)
        glow.locations = [0.3, 0.6, 1]
        glow.startPoint = CGPoint(x: 0.5, y: 0.5); glow.endPoint = CGPoint(x: 1, y: 1)
        layer.addSublayer(glow)
        set.contentMode = .scaleToFill
        addSubview(set)
        addSubview(tube)

        panel.axis = .vertical
        panel.spacing = 0
        addSubview(panel)
        func text(_ s: String, _ size: CGFloat, _ weight: UIFont.Weight, _ colour: UIColor, _ spacing: CGFloat, after: CGFloat) -> UILabel {
            let l = UILabel()
            style(l, s, size, weight, colour, spacing)
            l.numberOfLines = 0
            panel.addArrangedSubview(l)
            panel.setCustomSpacing(after, after: l)
            labels.append(l)
            return l
        }
        _ = text("NO SIGNAL", 11, .medium, OGTV.gold, 4.6, after: 12)
        let rule = UIView()
        rule.backgroundColor = OGTV.gold.withAlphaComponent(0.55)
        rule.translatesAutoresizingMaskIntoConstraints = false
        panel.addArrangedSubview(rule)
        NSLayoutConstraint.activate([rule.widthAnchor.constraint(equalToConstant: 28), rule.heightAnchor.constraint(equalToConstant: 1)])
        panel.setCustomSpacing(16, after: rule)
        _ = text("You’re offline", 26, .light, OGTV.ink, 0.2, after: 10)
        let note = text("OGTV tunes back in by itself as soon as you’re online", 13.5, .light, OGTV.ink.withAlphaComponent(0.6), 0.1, after: 16)
        note.widthAnchor.constraint(lessThanOrEqualToConstant: 270).isActive = true
        style(count, " ", 10.5, .medium, OGTV.ink.withAlphaComponent(0.45), 2.5)
        panel.addArrangedSubview(count)
        panel.setCustomSpacing(22, after: count)
        labels.append(count)
        let b = UIButton(type: .system)
        b.setAttributedTitle(NSAttributedString(string: "TRY AGAIN", attributes: [.kern: 1.8, .font: UIFont.systemFont(ofSize: 11.5, weight: .medium), .foregroundColor: OGTV.gold]), for: .normal)
        b.accessibilityLabel = "Try again"
        b.layer.borderColor = OGTV.gold.withAlphaComponent(0.8).cgColor
        b.layer.borderWidth = 1.2
        b.layer.cornerRadius = 21
        b.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([b.heightAnchor.constraint(equalToConstant: 42), b.widthAnchor.constraint(equalToConstant: 142)])
        b.addAction(UIAction { [weak self] _ in self?.onRetry() }, for: .touchUpInside)
        panel.addArrangedSubview(b)
    }
    required init?(coder: NSCoder) { fatalError() }

    private func style(_ l: UILabel, _ s: String, _ size: CGFloat, _ weight: UIFont.Weight, _ colour: UIColor, _ spacing: CGFloat) {
        let p = NSMutableParagraphStyle()
        p.lineHeightMultiple = 1.12
        p.alignment = wide ? .left : .center
        l.attributedText = NSAttributedString(string: s, attributes: [.kern: spacing, .font: UIFont.systemFont(ofSize: size, weight: weight), .foregroundColor: colour, .paragraphStyle: p])
    }
    private var wide: Bool { bounds.width > bounds.height * 1.25 }

    // The words beside the set when the room is wide, under it otherwise; in either, the pair is centred as one
    override func layoutSubviews() {
        super.layoutSubviews()
        let safe = bounds.inset(by: safeAreaInsets), w = safe.width, h = safe.height
        guard w > 0, h > 0 else { return }
        panel.alignment = wide ? .leading : .center
        for l in labels { l.textAlignment = wide ? .left : .center }
        let most = wide ? w * 0.34 : min(w - 48, 400)
        let size = panel.systemLayoutSizeFitting(CGSize(width: most, height: 0), withHorizontalFittingPriority: .defaultLow, verticalFittingPriority: .fittingSizeLevel)
        let pw = min(size.width, most), ph = size.height
        var s = CGRect.zero
        if wide {
            let sw = min(w * 0.54, h * 0.74 * Self.aspect, 800), sh = sw / Self.aspect, gap: CGFloat = 36
            let x = safe.minX + (w - sw - gap - pw) / 2
            s = CGRect(x: x, y: safe.minY + (h - sh) / 2, width: sw, height: sh)
            panel.frame = CGRect(x: x + sw + gap, y: safe.minY + (h - ph) / 2, width: pw, height: ph).integral
        } else {
            let sw = min(w * 0.94, 620), sh = sw / Self.aspect, gap: CGFloat = 30
            let y = safe.minY + (h - sh - gap - ph) / 2
            s = CGRect(x: safe.minX + (w - sw) / 2, y: y, width: sw, height: sh)
            panel.frame = CGRect(x: safe.minX + (w - pw) / 2, y: y + sh + gap, width: pw, height: ph).integral
        }
        set.frame = s
        tube.frame = CGRect(x: s.minX + s.width * Self.hole.l, y: s.minY + s.height * Self.hole.t, width: s.width * (Self.hole.r - Self.hole.l), height: s.height * (Self.hole.b - Self.hole.t))
        let g = tube.frame.width * 1.9
        CATransaction.begin(); CATransaction.setDisableActions(true)
        glow.frame = CGRect(x: tube.frame.midX - g / 2, y: tube.frame.midY - g / 2, width: g, height: g)
        CATransaction.commit()
    }

    /// Up, with the time until the app tries again by itself; or down (the page has come)
    func show(_ on: Bool, nextTry: TimeInterval = 0) {
        timer?.invalidate()
        tube.running = on
        guard on else { isHidden = true; return }
        nextAt = CACurrentMediaTime() + nextTry
        if isHidden { isHidden = false; alpha = 0; UIView.animate(withDuration: 0.6) { self.alpha = 1 } }
        timer = .scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in self?.tell() }
        tell()
    }

    /// A try is being made now: it stays up, and says so
    func trying() { nextAt = 0; tell() }

    private func tell() {
        let left = Int((nextAt - CACurrentMediaTime()).rounded(.up))
        let s = nextAt == 0 || left <= 0 ? "TRYING AGAIN…" : "TRYING AGAIN IN \(left) S"
        if count.attributedText?.string != s { style(count, s, 10.5, .medium, OGTV.ink.withAlphaComponent(0.45), 2.5); setNeedsLayout() }
    }

    /// The tube's picture: a few frames of noise made once, tiled as grain and moved about; nothing is drawn grain by grain
    private final class Tube: UIView {
        private static let grain: [CGImage] = (0..<5).compactMap { _ in
            let n = 96
            var px = [UInt8](repeating: 0, count: n * n)
            for i in px.indices { px[i] = UInt8.random(in: 55...255) }
            return CGDataProvider(data: Data(px) as CFData).flatMap {
                CGImage(width: n, height: n, bitsPerComponent: 8, bitsPerPixel: 8, bytesPerRow: n, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: [], provider: $0, decode: nil, shouldInterpolate: false, intent: .defaultIntent)
            }
        }
        private let ident = OfflineView.picture("offline_ident", "png")
        private lazy var red = tinted(UIColor(red: 1, green: 0.31, blue: 0.31, alpha: 1))
        private lazy var cyan = tinted(UIColor(red: 0.31, green: 0.78, blue: 1, alpha: 1))
        private var k = 0
        private var timer: Timer?
        var running = false {
            didSet {
                timer?.invalidate(); timer = nil
                if running { timer = .scheduledTimer(withTimeInterval: 0.07, repeats: true) { [weak self] _ in self?.setNeedsDisplay() } }
            }
        }

        override init(frame: CGRect) {
            super.init(frame: frame)
            isOpaque = false
            isUserInteractionEnabled = false
            contentMode = .redraw
            contentScaleFactor = 2
        }
        required init?(coder: NSCoder) { fatalError() }

        private func tinted(_ c: UIColor) -> UIImage? { ident?.withTintColor(c, renderingMode: .alwaysOriginal) }

        override func draw(_ r: CGRect) {
            guard let c = UIGraphicsGetCurrentContext(), bounds.width > 1, !Self.grain.isEmpty else { return }
            let b = bounds, t = CACurrentMediaTime()
            UIBezierPath(roundedRect: b, byRoundingCorners: .allCorners, cornerRadii: CGSize(width: b.width * 0.06, height: b.height * 0.09)).addClip()
            UIColor(white: 0.12, alpha: 1).setFill(); c.fill(b)
            let g = Self.grain[k]; k = (k + 1) % Self.grain.count
            let cell: CGFloat = 1.5 * 96 // one grain a point and a half across
            c.interpolationQuality = .none
            let tear = t.truncatingRemainder(dividingBy: 4.6) < 0.16 // now and then, for a moment, a small tear
            let slices = tear ? 7 : 1
            for i in 0..<slices {
                let s = CGRect(x: b.minX, y: b.minY + b.height * CGFloat(i) / CGFloat(slices), width: b.width, height: b.height / CGFloat(slices))
                c.saveGState(); c.clip(to: s); c.setAlpha(0.88)
                c.draw(g, in: CGRect(x: -CGFloat.random(in: 0..<cell), y: -CGFloat.random(in: 0..<cell), width: cell, height: cell), byTiling: true)
                c.restoreGState()
            }
            c.interpolationQuality = .default
            let bandH = b.height * 0.2, y = -bandH + CGFloat(t.truncatingRemainder(dividingBy: 5.2) / 5.2) * (b.height + bandH) // the band rolls down every 5.2 s
            if let band = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: [0, 0.14, 0.25, 0.14, 0].map { UIColor(white: 1, alpha: $0).cgColor } as CFArray, locations: [0, 0.3, 0.5, 0.7, 1]) {
                c.drawLinearGradient(band, start: CGPoint(x: 0, y: y), end: CGPoint(x: 0, y: y + bandH), options: [])
            }
            if let p = ident, p.size.width > 0 {
                let iw = b.width * 0.46, ih = iw * p.size.height / p.size.width
                let at = CGRect(x: b.midX - iw / 2, y: b.midY - ih / 2, width: iw, height: ih)
                if tear { red?.draw(in: at.offsetBy(dx: -3, dy: 0), blendMode: .normal, alpha: 0.31); cyan?.draw(in: at.offsetBy(dx: 3, dy: 0), blendMode: .normal, alpha: 0.31) } // torn: ghosts in red and cyan
                p.draw(in: at, blendMode: .normal, alpha: 0.42 + 0.04 * sin(t / 0.9)) // it breathes, barely
            }
            UIColor(white: 0, alpha: 0.25).setFill()
            var line = b.minY
            while line < b.maxY { c.fill(CGRect(x: b.minX, y: line, width: b.width, height: 1)); line += 2.5 }
            if let shade = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: [0, 0.15, 0.6].map { UIColor(white: 0, alpha: $0).cgColor } as CFArray, locations: [0.5, 0.78, 1]) {
                let m = CGPoint(x: b.midX, y: b.midY)
                c.drawRadialGradient(shade, startCenter: m, startRadius: 0, endCenter: m, endRadius: b.width * 0.62, options: [.drawsAfterEndLocation])
            }
        }
    }
}
