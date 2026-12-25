// Runs before the first paint. The page starts light; it starts dark only for someone who chose a dark theme.
(function () {
  var root = document.documentElement;
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i) || "";
      if (!/^typingforge:v3:.+:preferences$/.test(key)) continue;
      var saved = JSON.parse(localStorage.getItem(key) || "{}").values;
      if (saved && saved.theme && !/^(sparow-light|forge-light|paper)$/.test(saved.theme)) root.dataset.start = "dark";
    }
    // The opening film on the front page and the typing test is dark in every theme.
    var base = document.currentScript.src.replace(/theme\.js.*$/, "");
    var page = (location.origin + location.pathname).slice(base.length).replace(/\/$/, "");
    if ((page === "" || page === "typing-test") && localStorage.getItem("sparowtype.opening-animation.enabled") !== "false") root.dataset.film = "";
  } catch (error) {
    // Storage is blocked: start light.
  }
})();
