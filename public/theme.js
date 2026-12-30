// Runs before the first paint. The page starts light; it starts dark only where a dark theme was showing last.
(function () {
  var root = document.documentElement;
  try {
    // The theme this browser showed last, whoever was signed in. Older visits saved only the guest's choice.
    var start = localStorage.getItem("sparowtype.start-theme");
    if (!start) {
      var saved = (JSON.parse(localStorage.getItem("typingforge:v3:guest:preferences") || "null") || {}).values;
      if (saved && saved.theme && !/^(sparow-light|forge-light|paper)$/.test(saved.theme)) start = "dark";
    }
    if (start === "dark") root.dataset.start = "dark";
    // The opening film on the front page and the typing test is dark in every theme.
    var base = document.currentScript.src.replace(/theme\.js.*$/, "");
    var page = (location.origin + location.pathname).slice(base.length).replace(/\/$/, "");
    if ((page === "" || page === "typing-test") && localStorage.getItem("sparowtype.opening-animation.enabled") !== "false") root.dataset.film = "";
  } catch (error) {
    // Storage is blocked: start light.
  }
})();
// The first file of the site did not arrive although there is internet: load the page anew, three times at most in one visit.
addEventListener("error", function (event) {
  var file = event.target, tries;
  if (!file || file.tagName !== "SCRIPT" || file.type !== "module" || navigator.onLine === false) return;
  try {
    tries = Number(sessionStorage.getItem("sparowtype-start-reloaded")) || 0;
    if (tries > 2) return;
    sessionStorage.setItem("sparowtype-start-reloaded", String(tries + 1));
  } catch (error) { return; }
  setTimeout(function () { location.reload(); }, [800, 2500, 6000][tries]);
}, true);
// Ctrl K before the site itself listens: it is kept, and the search opens as soon as it can.
addEventListener("keydown", globalThis.sparowEarlyKey = function (event) {
  if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === "k") { event.preventDefault(); globalThis.sparowSearch = true; }
});
