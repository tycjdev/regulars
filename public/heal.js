/*
 * Blank-page safety net. If someone opens Regulars in the few seconds while a new version is going live, the server can
 * answer a request for the app's code with the HTML page instead. Files under /assets/ are cached for a year, so the
 * browser would keep that wrong copy and show a blank page until the next update.
 * When the app's own code or styles fail to load, fetch fresh copies once (which replaces the cached ones), then reload.
 * It tries once per page version, so it can never loop. Kept as a plain file because the security policy blocks inline scripts.
 */
(function () {
  var KEY = 'regulars:healed'
  var busy = false
  window.addEventListener('error', function (e) {
    var el = e.target
    if (busy || !el || (el.tagName !== 'SCRIPT' && el.tagName !== 'LINK')) return
    var url = el.src || el.href || ''
    if (url.indexOf('/assets/') < 0) return
    var files = [].slice.call(document.querySelectorAll('script[src*="/assets/"], link[rel="stylesheet"][href*="/assets/"]'))
      .map(function (n) { return n.src || n.href })
    var version = files.join(' ')
    try {
      if (sessionStorage.getItem(KEY) === version) return   // already tried for this version: leave it to the user
      sessionStorage.setItem(KEY, version)
    } catch (_) { return }   // no storage means no loop guard, so don't try
    busy = true
    Promise.all(files.map(function (u) { return fetch(u, { cache: 'reload' }).catch(function () {}) }))
      .then(function () { location.reload() })
  }, true)
})()
