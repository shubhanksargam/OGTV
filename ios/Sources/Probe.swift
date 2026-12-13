#if DEBUG
import UIKit
import WebKit

/// For the tests only (debug builds, launch argument -probe 1): what the page and its player are doing, read twice a second into a
/// label the tests can read, going on out of sight for as long as iOS lets the app run. -consent 1 accepts the Terms on a copy of
/// the site on the Mac, as the tests open it afresh each time.
enum Probe {
    private static var on: Bool { UserDefaults.standard.bool(forKey: "probe") }
    private static let label = UILabel()
    private static var away: [String] = []

    static func prepare(_ c: WKUserContentController) {
        guard on, UserDefaults.standard.bool(forKey: "consent") else { return }
        c.addUserScript(WKUserScript(source: """
            if(location.hostname==="localhost") try{localStorage.setItem("ogtv-terms",JSON.stringify({v:"1.0",at:new Date().toISOString()}))}catch(e){}
            window.__load=Date.now();
            (function(){var K="probe-log", log=function(m){try{var a=JSON.parse(sessionStorage.getItem(K)||"[]"); a.push((Date.now()%1000000)+" "+m); sessionStorage.setItem(K,JSON.stringify(a.slice(-40)))}catch(x){}}; window.__plog=log; log("LOADED "+innerWidth+"x"+innerHeight);
              ["beforeunload","pagehide"].forEach(function(k){addEventListener(k,function(){log(k)})}); addEventListener("error",function(e){log("ERR "+e.message)});
              ["touchstart","touchend","touchcancel"].forEach(function(k){addEventListener(k,function(e){var q=e.changedTouches[0]; log(k+" "+Math.round(q.clientX)+","+Math.round(q.clientY)+(window.lookNow?" "+lookNow:""))},{passive:true,capture:true})});
              addEventListener("DOMContentLoaded",function(){var last="", see=function(){var r=document.documentElement.className.split(" ").filter(function(c){return /pulling|refreshing|down|turning/.test(c)}).join("+"), p=document.getElementById("ptr"), n=r+" ptr:"+(p?p.className:"-"); if(n!==last){last=n; log(n)}};
                var o=new MutationObserver(see); o.observe(document.documentElement,{attributes:true,attributeFilter:["class"]}); var p=document.getElementById("ptr"); if(p) o.observe(p,{attributes:true,attributeFilter:["class"]})})})(); window.__far=0; window.__touch={}; window.__gest=[]; ["touchstart","touchmove","touchend","touchcancel"].forEach(function(k){addEventListener(k,function(e){try{var q=e.touches[0]||e.changedTouches[0], g=window.__gest; if(k==="touchstart") g.length=0; if(k==="touchmove"&&g.length>3&&g.length<60){g.push(Math.round(q.clientY)); return} var el=q.target; g.push(k.slice(5)+" "+Math.round(q.clientX)+","+Math.round(q.clientY)+(k==="touchstart"?" on "+(el.id||el.className||el.nodeName)+" pic "+!!(el.closest&&el.closest("#fsCatch,.crt-glass,#tapCatch,#static,#card"))+" zone "+(typeof pullZone==="function"?pullZone(q.clientY):"?")+" h "+innerHeight+" sy "+scrollY+" room "+!!(el.closest&&el.closest("#main-tv")):"")+" c"+e.cancelable)}catch(x){window.__gest.push("err "+x)}},{passive:true,capture:true})}); ["touchstart","touchmove","touchend","touchcancel"].forEach(function(t){addEventListener(t,function(){__touch[t]=(__touch[t]||0)+1; var e=document.getElementById("main-tv"); if(e&&t==="touchmove") requestAnimationFrame(function(){requestAnimationFrame(function(){window.__far=Math.max(window.__far,Math.round(new DOMMatrix(getComputedStyle(e).transform).m42))})})},{passive:true,capture:true})});
            window.__errs=[]; addEventListener("error",function(e){__errs.push(String(e.message).slice(0,120))}); addEventListener("unhandledrejection",function(e){__errs.push("promise: "+String(e.reason).slice(0,120))});
            addEventListener("message",function(e){if(e.data&&e.data.ogtvYt) window.__yt=e.data.ogtvYt});
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // What YouTube's own player says of the programme (why it doesn't play, when it doesn't): read only, in debug builds' tests
        c.addUserScript(WKUserScript(source: """
            if(/youtube(-nocookie)?\\.com$/.test(location.hostname)&&/embed/.test(location.pathname)) setInterval(function(){try{
              var p=document.getElementById("movie_player"), r=p&&p.getPlayerResponse?p.getPlayerResponse():null, s=r&&r.playabilityStatus||{}, v=document.querySelector("video"), e=document.querySelector(".ytp-error-content-wrap,.ytp-error");
              top.postMessage({ogtvYt:{status:s.status||"",reason:String(s.reason||(e?e.innerText:"")).slice(0,160),t:v?Math.round(v.currentTime):null,paused:v?v.paused:null,size:v?v.videoWidth+"x"+v.videoHeight:"",err:v&&v.error?v.error.code:null,ref:document.referrer}},"*")}catch(x){}},500);
            """, injectionTime: .atDocumentStart, forMainFrameOnly: false))
    }

    static func show(in root: RootViewController) {
        guard on else { return }
        label.frame = CGRect(x: 0, y: 60, width: 4, height: 4)
        label.textColor = .clear
        label.isUserInteractionEnabled = false
        label.accessibilityIdentifier = "probe"
        root.view.addSubview(label)
        Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak root] _ in
            guard let root else { return }
            root.view.bringSubviewToFront(label)
            root.web.evaluateJavaScript("""
                (function(){try{var p=typeof player!=="undefined"&&player&&MODE==="yt"?player:null, m=new DOMMatrix(getComputedStyle($("main-tv")).transform);
                return JSON.stringify({started:started,muted:muted,look:lookNow,retro:retro,ch:CHANNELS[cur].name,n:cur,state:p&&p.getPlayerState?p.getPlayerState():null,t:p&&p.getCurrentTime?Math.round(p.getCurrentTime()*10)/10:null,
                pm:p&&p.isMuted?p.isMuted():null,q:p&&p.getPlaybackQuality?p.getPlaybackQuality():null,size:innerWidth+"x"+innerHeight,pull:Math.round(m.m42),y:scrollY,load:window.__load||0,far:window.__far||0,touch:window.__touch||null,gest:(window.__gest||[]).join(" | "),log:sessionStorage.getItem("probe-log")||"",age:Date.now()-(window.__load||0),room:document.getElementById("room")?getComputedStyle(document.getElementById("room")).transform:"",asked:window.asked||null,terms:!!$("termsVeil"),mode:MODE,yt:!!window.YT,youtube:window.__yt||null,v:[].slice.call(document.scripts).map(function(s){return s.src}).filter(function(s){return /app\\.js/.test(s)})[0]||"",
                tip:!!document.querySelector(".ios-tip"),errs:window.__errs||[]})}catch(e){return JSON.stringify({wait:String(e).slice(0,80)})}})()
                """) { r, _ in
                let s = r as? String ?? "{}"
                let state = UIApplication.shared.applicationState
                if state == .background, let d = s.data(using: .utf8), let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] {
                    away.append("\(o["state"] ?? "-")@\(o["t"] ?? "-")")
                }
                label.text = s
                label.accessibilityLabel = s
                label.accessibilityValue = away.suffix(40).joined(separator: " ")
            }
        }
    }
}
#endif
