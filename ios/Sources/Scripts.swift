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
    /// OGTV Home only, in YouTube's frame: its labels over the picture (the title and channel, share, More videos, its logo) are
    /// hidden, as in the Android home build. YouTube's policies don't allow it: the App Store's OGTV has none of it
    static let noLabels = """
        (function(){if(!/(^|\\.)youtube(-nocookie)?\\.com$/.test(location.hostname)) return;
          var css=".ytPlayerControlsContainerHost,.player-controls-background-container,.fullscreen-controls,.ytp-watermark,.ytp-chrome-top,.ytp-chrome-bottom,.ytp-gradient-top,.ytp-pause-overlay,.ytp-unmute,ytm-watch-player-controls,.player-controls-content,.player-controls-background{display:none!important}";
          var add=function(){var s=document.createElement("style"); s.textContent=css; (document.head||document.documentElement).appendChild(s)};
          if(document.documentElement) add(); else document.addEventListener("readystatechange",add,{once:true})})();
        """

    /// OGTV Home only, in YouTube's frame: the sound plays on with the iPhone locked or another app in front. The frame is told it
    /// is always in view (its player pauses itself otherwise), and when iOS pauses the video as OGTV leaves the screen, it is
    /// started again; a pause OGTV or the lock screen asks for stays a pause. The lock screen's next and previous change channel.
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
            var d=document, real=Object.getOwnPropertyDescriptor(Document.prototype,"hidden").get, away=function(){return real.call(d)}, hidAt=0, lostAt=0, asked=0;
            var set=function(k,v){try{Object.defineProperty(d,k,{get:function(){return v},configurable:true})}catch(e){}};
            set("hidden",false); set("webkitHidden",false); set("visibilityState","visible"); set("webkitVisibilityState","visible");
            // The video paused by iOS (lostAt: not by a call of pause) as OGTV left the screen (hidAt), in either order, seconds apart
            // on a busy iPhone: both start the same tries, and the app asks for one too (ogtvOn)
            var on=window.ogtvOn=function(){var v=d.querySelector("video"), now=Date.now();
              if(v&&v.paused&&!v.ended&&away()&&lostAt&&hidAt&&Math.abs(lostAt-hidAt)<6000&&now-Math.max(lostAt,hidAt)<9000&&asked<lostAt) v.play().catch(function(){})};
            var tries=function(){[0,100,300,600,1000,1600,2500,4000,6000,8000].forEach(function(t){setTimeout(on,t)})};
            ["visibilitychange","webkitvisibilitychange","freeze","pagehide"].forEach(function(t){window.addEventListener(t,function(e){if(t==="visibilitychange"&&away()){hidAt=Date.now(); tries()} e.stopImmediatePropagation()},true)});
            var P=HTMLMediaElement.prototype, pause=P.pause; P.pause=function(){asked=Date.now(); return pause.call(this)};
            d.addEventListener("pause",function(e){if(e.target.ended||Date.now()-asked<400) return; lostAt=Date.now(); tries()},true);
            d.addEventListener("playing",function(){if(!away()) lostAt=0},true);
            window.webkit.messageHandlers.ogtvMedia.postMessage("here");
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
