// The installed iOS app is served from capacitor://localhost, which sends no Referer, so YouTube refuses to play there
// (error 153). The app frames player.html instead: that page has a web address of its own, embeds one video and passes
// the player's messages between the app and YouTube. The video id travels in the #fragment, so it never reaches our server.
(function () {
  "use strict";
  var app = "capacitor://localhost";
  var youtube = "https://www.youtube-nocookie.com";
  var match = /^#v=([A-Za-z0-9_-]{11})$/.exec(window.location.hash);
  // Framed by the app only: opened on its own, a link to this page must not show a video under MCY's address.
  if (window.parent === window || !match) return;
  var frame = document.createElement("iframe");
  frame.title = "Video bài học";
  frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share";
  frame.allowFullscreen = true;
  frame.src = youtube + "/embed/" + match[1] + "?autoplay=1&playsinline=1&rel=0&modestbranding=1&fs=1&enablejsapi=1&origin=" + encodeURIComponent(window.location.origin);
  window.addEventListener("message", function (event) {
    if (!frame.contentWindow) return;
    if (event.source === frame.contentWindow && event.origin === youtube) window.parent.postMessage(event.data, app);
    else if (event.source === window.parent && event.origin === app) frame.contentWindow.postMessage(event.data, youtube);
  });
  // A change of only the #fragment does not reload a frame by itself.
  window.addEventListener("hashchange", function () { window.location.reload(); });
  document.body.appendChild(frame);
})();
