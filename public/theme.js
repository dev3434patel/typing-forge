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
