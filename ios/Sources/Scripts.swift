import Foundation

/// The scripts the app adds to its pages as they start.
enum Scripts {
    /// OGTV's own page (never a frame in it): marks it as the phone app before anything is drawn, as the Android app does
    /// (native-intro: the app plays the opening; intro-wait: the console stays dark until it is told the opening is over), gives
    /// it the bridge it talks to the app through, and keeps it from being pinched or double-tapped larger. The website's tip to
    /// add OGTV to the Home Screen is for Safari only
    static var page: String {
        """
        (function(){
          if(location.protocol!=="https:"&&location.hostname!=="localhost") return;
          var a=function(){document.documentElement.classList.add("phone-app","app","native-intro","intro-wait")};
          if(document.documentElement) a(); else document.addEventListener("readystatechange",a,{once:true});
          window.ogtvApp={postMessage:function(m){window.webkit.messageHandlers.ogtv.postMessage(String(m))}};
          try{sessionStorage.setItem("ogtv-ios-tip","1")}catch(e){}
          document.addEventListener("DOMContentLoaded",function(){
            var m=document.querySelector("meta[name=viewport]"); if(m) m.content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
            var s=document.createElement("style"); s.textContent="html{-webkit-text-size-adjust:100%}body{-webkit-touch-callout:none}"; document.head.append(s)});
        })();
        """
    }

    #if HOME
    /// OGTV Home only, in YouTube's frame: the sound plays on with the iPhone locked or another app in front. The frame is told it
    /// is always in view (its player pauses itself otherwise), and when iOS pauses the video as OGTV leaves the screen, it is
    /// started again, once; a pause OGTV asks for, or a call, stays a pause. The lock screen's next and previous change channel.
    /// This changes YouTube's player, which its policies don't allow: the App Store's OGTV has none of it
    static var keepPlaying: String {
        #if DEBUG
        let standIn = "&&location.hostname!==\"127.0.0.1\"" // the tests' own player (UITests/standin)
        #else
        let standIn = ""
        #endif
        return """
        (function(){
          if(!/(^|\\.)youtube(-nocookie)?\\.com$/.test(location.hostname)\(standIn)) return;
          try{["yt-player-performance-cap","yt-player-performance-cap-active-set"].forEach(function(k){localStorage.removeItem(k)})}catch(e){}
          try{
            var d=document, real=Object.getOwnPropertyDescriptor(Document.prototype,"hidden").get, away=function(){return real.call(d)}, hidAt=0, asked=0;
            var set=function(k,v){try{Object.defineProperty(d,k,{get:function(){return v},configurable:true})}catch(e){}};
            set("hidden",false); set("webkitHidden",false); set("visibilityState","visible"); set("webkitVisibilityState","visible");
            ["visibilitychange","webkitvisibilitychange","freeze","pagehide"].forEach(function(t){window.addEventListener(t,function(e){if(away()) hidAt=Date.now(); e.stopImmediatePropagation()},true)});
            var P=HTMLMediaElement.prototype, pause=P.pause; P.pause=function(){asked=Date.now(); return pause.call(this)};
            d.addEventListener("pause",function(e){var v=e.target; if(Date.now()-asked<400||v.ended) return;
              [0,200,600,1500].forEach(function(t){setTimeout(function(){if(v.paused&&away()&&Date.now()-hidAt<5000&&Date.now()-asked>400) v.play().catch(function(){})},t)})},true);
          }catch(e){}
          try{
            var ms=navigator.mediaSession, own=ms.setActionHandler.bind(ms), ours={nexttrack:"chup",previoustrack:"chdown"};
            Object.keys(ours).forEach(function(k){own(k,function(){window.webkit.messageHandlers.ogtvMedia.postMessage(ours[k])})});
            ms.setActionHandler=function(k,f){if(!ours[k]) return own(k,f)};
          }catch(e){}
        })();
        """
    }
    #endif
}
