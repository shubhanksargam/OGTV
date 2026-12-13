import UIKit

/// What the app is: the site it opens, its colours, and which of the two apps this is (see project.yml).
enum OGTV {
    static let host = "ogtv.co.in"
    #if HOME
    static let home = true
    #else
    static let home = false
    #endif

    /// The site: a debug build can be pointed at a copy on the Mac (launch argument: -site http://localhost:8123)
    static let site: String = {
        #if DEBUG
        if let s = UserDefaults.standard.string(forKey: "site"), s.hasPrefix("http") { return s.hasSuffix("/") ? String(s.dropLast()) : s }
        #endif
        return "https://\(host)"
    }()

    static var version: String { Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1" }

    static let ground = UIColor(red: 8 / 255, green: 7 / 255, blue: 11 / 255, alpha: 1)      // the console's dark
    static let gold = UIColor(red: 242 / 255, green: 160 / 255, blue: 61 / 255, alpha: 1)
    static let ink = UIColor(red: 244 / 255, green: 241 / 255, blue: 236 / 255, alpha: 1)

    /// The app's own settings (Help and About on the page): the opening, and (Home) playing on out of sight. Both on at first
    static var opening: Bool { get { flag("opening") } set { UserDefaults.standard.set(newValue, forKey: "opening") } }
    static var background: Bool { get { home && flag("bg") } set { UserDefaults.standard.set(newValue, forKey: "bg") } }
    static func flag(_ k: String) -> Bool { UserDefaults.standard.object(forKey: k) == nil ? true : UserDefaults.standard.bool(forKey: k) }

    /// Pages of the site that aren't a channel (a link to one opens in Safari)
    static let notChannels: Set<String> = ["privacy", "terms", "app", "link", "for", "tv", "js", "css", "img", "audio", "fonts", "desc", "worker"]

    static func channel(_ u: URL?) -> String? {
        guard let u, isSite(u) else { return nil }
        return channel(slug: u.path.trimmingCharacters(in: CharacterSet(charactersIn: "/")))
    }
    static func channel(slug: String) -> String? {
        slug.range(of: "^[a-z0-9-]{2,40}$", options: .regularExpression) != nil && !notChannels.contains(slug) ? slug : nil
    }
    static func isSite(_ u: URL) -> Bool {
        if u.host == host { return true }
        guard let s = URL(string: site) else { return false }
        return u.scheme == s.scheme && u.host == s.host && u.port == s.port
    }
    static func address(channel: String?) -> URL { URL(string: channel.map { "\(site)/\($0)/?app=phone" } ?? "\(site)/?app=phone")! }
}

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool { true }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var root: RootViewController? { window?.rootViewController as? RootViewController }

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: scene)
        w.backgroundColor = OGTV.ground
        // A channel's link (ogtv.co.in/<channel>/, once the app is signed for it) or the icon's long press: that channel
        let channel = options.userActivities.lazy.compactMap { OGTV.channel($0.webpageURL) }.first ?? options.shortcutItem.flatMap { OGTV.channel(slug: $0.type) }
        w.rootViewController = RootViewController(channel: channel)
        w.makeKeyAndVisible()
        window = w
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        if let c = OGTV.channel(userActivity.webpageURL) { root?.open(channel: c) }
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor item: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        let c = OGTV.channel(slug: item.type)
        if let c { root?.open(channel: c) }
        completionHandler(c != nil)
    }

    func sceneDidEnterBackground(_ scene: UIScene) { root?.outOfSight() }
    func sceneWillEnterForeground(_ scene: UIScene) { root?.inSight() }
}
