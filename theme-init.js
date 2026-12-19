/* Runs synchronously in <head>, before first paint, so the page never
   flashes the wrong theme. Stored choice wins; otherwise follow the OS. */
(function () {
  var theme = null;
  try { theme = localStorage.getItem("pm.theme"); } catch (e) { /* storage blocked */ }

  if (theme !== "light" && theme !== "dark") {
    var prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
    theme = prefersLight ? "light" : "dark";
  }
  document.documentElement.setAttribute("data-theme", theme);
})();
