// A coarse device fingerprint: browser family + operating system + client
// type. Coarse on purpose, so it stays the same across browser updates and
// network changes, but a cookie or token copied to an attacker's machine
// (different browser or OS) no longer matches.
function deviceKeyFromUserAgent(userAgent) {
  const ua = userAgent || "";
  const browser =
    /Edg\//.test(ua) ? "edge" :
    /OPR\/|Opera/.test(ua) ? "opera" :
    /SamsungBrowser/.test(ua) ? "samsung" :
    /Firefox\/|FxiOS/.test(ua) ? "firefox" :
    /Chrome\/|CriOS/.test(ua) ? "chrome" :
    /Safari\//.test(ua) ? "safari" :
    /Dart\/|okhttp|CFNetwork/i.test(ua) ? "app" : "other";
  const os =
    /Android/.test(ua) ? "android" :
    /iPhone|iPad|iPod/.test(ua) ? "ios" :
    /Windows/.test(ua) ? "windows" :
    /Mac OS X|Macintosh/.test(ua) ? "macos" :
    /CrOS/.test(ua) ? "chromeos" :
    /Linux/.test(ua) ? "linux" : "other";
  return `${browser}:${os}`;
}

function deviceKey(req) {
  const client = req.get("x-rooma-client") === "mobile" ? "mobile" : "web";
  return `${client}:${deviceKeyFromUserAgent(req.get("user-agent"))}`;
}

module.exports = { deviceKey, deviceKeyFromUserAgent };
