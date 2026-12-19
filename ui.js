/* UI layer: theme, navigation, scroll behaviour, copy buttons, notices.
   Prediction logic and API calls live in app.js. */
(() => {
  "use strict";

  /* ------------------------------------------------------------------
   * Configure these
   * ------------------------------------------------------------------ */
  const LINKS = {
    github: "https://github.com/priyansh-commits", // set to this project's repo URL when it exists
    email: "",                                      // e.g. "you@example.com". Empty = Contact button opens GitHub.
  };

  const KEY_THEME = "pm.theme";
  const KEY_NOTICE = "pm.noticeDismissed";
  const THEME_COLOR = { dark: "#0B1220", light: "#F4F7FA" };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const prefersReducedMotion = () =>
    !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* blocked */ } },
  };

  const root = document.documentElement;

  /* ------------------------------------------------------------------
   * Toasts
   * ------------------------------------------------------------------ */
  const toastBox = $("#toasts");
  function toast(message) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    toastBox.appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  /* ------------------------------------------------------------------
   * Theme
   * ------------------------------------------------------------------ */
  const themeBtn = $("#themeToggle");

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    themeBtn.setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEME_COLOR[theme]);
  }

  applyTheme(root.getAttribute("data-theme") === "light" ? "light" : "dark");

  themeBtn.addEventListener("click", () => {
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    store.set(KEY_THEME, next);
  });

  // Follow the OS only while the user has not chosen a theme themselves.
  if (window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (e) => { if (!store.get(KEY_THEME)) applyTheme(e.matches ? "light" : "dark"); };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
  }

  /* ------------------------------------------------------------------
   * Mobile menu + API settings popover
   * ------------------------------------------------------------------ */
  const topbar = $("#topbar");
  const menuBtn = $("#menuToggle");
  const settings = $("#apiSettings");

  function setMenu(open) {
    topbar.dataset.menu = open ? "open" : "closed";
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }

  menuBtn.addEventListener("click", () => setMenu(topbar.dataset.menu !== "open"));

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (topbar.dataset.menu === "open") { setMenu(false); menuBtn.focus(); }
    if (settings.open) { settings.open = false; $("summary", settings).focus(); }
  });

  document.addEventListener("click", (e) => {
    if (settings.open && !settings.contains(e.target)) settings.open = false;
    if (topbar.dataset.menu === "open" && !topbar.contains(e.target)) setMenu(false);
  });

  window.addEventListener("resize", () => { if (window.innerWidth > 860) setMenu(false); });

  /* ------------------------------------------------------------------
   * Scroll: progress bar, back-to-top, active section
   * ------------------------------------------------------------------ */
  const bar = $("#progressBar");
  const toTop = $("#toTop");
  const navLinks = $$("#mainNav a");
  const sections = navLinks
    .map((a) => ({ link: a, el: document.getElementById(a.hash.slice(1)) }))
    .filter((s) => s.el);

  // On wide screens Predict and Results sit side by side and share a top edge.
  // Remember which one the user chose so the nav highlights it.
  let preferred = null;

  function updateActive() {
    const offset = (topbar.offsetHeight || 60) + 24;
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;

    let best = null;
    let tops = [];
    for (const s of sections) {
      const top = s.el.getBoundingClientRect().top;
      if (top <= offset) tops.push({ s, top });
    }
    if (tops.length) {
      const maxTop = Math.max(...tops.map((t) => t.top));
      const tied = tops.filter((t) => Math.abs(t.top - maxTop) < 4).map((t) => t.s);
      best = tied.find((s) => s.link === preferred) || tied[0];
    }
    if (atBottom && !best) best = sections[sections.length - 1];

    for (const s of sections) {
      if (best && s === best) s.link.setAttribute("aria-current", "location");
      else s.link.removeAttribute("aria-current");
    }
  }

  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(Math.max(window.scrollY / max, 0), 1) : 0;
      bar.style.transform = `scaleX(${ratio})`;
      toTop.hidden = window.scrollY < 400;
      updateActive();
      ticking = false;
    });
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  navLinks.forEach((a) => a.addEventListener("click", () => {
    preferred = a;
    navLinks.forEach((l) => l.removeAttribute("aria-current"));
    a.setAttribute("aria-current", "location");
    setMenu(false);
  }));

  // The click preference only matters until the user scrolls by hand.
  ["wheel", "touchmove", "keydown"].forEach((type) =>
    window.addEventListener(type, (e) => {
      if (type === "keydown" && !["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(e.key)) return;
      preferred = null;
    }, { passive: true })
  );

  toTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    $("#main").focus({ preventScroll: true });
  });

  /* ------------------------------------------------------------------
   * Copy buttons
   * ------------------------------------------------------------------ */
  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext !== false) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch { /* fall through to legacy path */ }
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:-1000px;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
    return ok;
  }

  const resetTimers = new WeakMap();
  function flash(btn, ok, label) {
    const original = btn.dataset.original || btn.textContent;
    btn.dataset.original = original;
    btn.textContent = ok ? "Copied" : "Copy failed";
    clearTimeout(resetTimers.get(btn));
    resetTimers.set(btn, setTimeout(() => { btn.textContent = original; }, 1600));
    toast(ok ? `${label} copied` : "Could not copy. Select the text and copy it manually.");
  }

  let lastResult = null;
  document.addEventListener("pm:result", (e) => { lastResult = e.detail; });

  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-copy-target], [data-copy-result]");
    if (!btn) return;

    if (btn.hasAttribute("data-copy-result")) {
      if (!lastResult || !window.PM) return;
      const { input, result } = lastResult;
      const text = JSON.stringify({ request: window.PM.buildRequest(input), response: result }, null, 2);
      flash(btn, await copyText(text), "Result");
      return;
    }

    const target = $(btn.dataset.copyTarget);
    if (!target) return;
    flash(btn, await copyText(target.textContent), btn.dataset.copyLabel || "Text");
  });

  /* ------------------------------------------------------------------
   * API reference: endpoint + live request body
   * ------------------------------------------------------------------ */
  const endpointText = $("#endpointText");
  const requestJson = $("#requestJson");
  const form = $("#predictForm");

  function renderEndpoint() {
    if (window.PM) endpointText.textContent = `${window.PM.getApiBase()}/predict`;
  }

  function renderRequest() {
    if (!window.PM) return;
    const v = window.PM.readForm();
    const numbers = ["air_temperature", "process_temperature", "rotational_speed", "torque", "tool_wear"];
    if (!numbers.every((k) => Number.isFinite(v[k]))) return; // keep the last valid body while a field is empty
    requestJson.textContent = JSON.stringify(window.PM.buildRequest(v), null, 2);
  }

  renderEndpoint();
  renderRequest();
  document.addEventListener("pm:apibase", renderEndpoint);
  form.addEventListener("input", renderRequest);
  form.addEventListener("change", renderRequest);
  form.addEventListener("reset", () => setTimeout(renderRequest, 0));
  $$("[data-preset]").forEach((b) => b.addEventListener("click", () => setTimeout(renderRequest, 0)));
  // Clicking a history row loads its values into the form without firing "input".
  $("#historyBody").addEventListener("click", () => setTimeout(renderRequest, 0));
  $("#historyBody").addEventListener("keydown", () => setTimeout(renderRequest, 0));

  /* ------------------------------------------------------------------
   * Storage notice (the app uses localStorage only: no cookies, no tracking)
   * ------------------------------------------------------------------ */
  const notice = $("#storageNotice");

  function showNotice(show) {
    notice.hidden = !show;
    document.body.classList.toggle("has-notice", show);
  }

  showNotice(store.get(KEY_NOTICE) !== "1");
  $("#dismissNotice").addEventListener("click", () => { store.set(KEY_NOTICE, "1"); showNotice(false); });
  $("#reopenNotice").addEventListener("click", () => {
    store.set(KEY_NOTICE, "");
    showNotice(true);
    $("#dismissNotice").focus();
  });

  /* ------------------------------------------------------------------
   * Footer
   * ------------------------------------------------------------------ */
  $("#year").textContent = String(new Date().getFullYear());

  const github = $("#githubLink");
  const contact = $("#contactBtn");

  if (LINKS.github) {
    github.href = LINKS.github;
  } else {
    github.hidden = true;
  }

  if (LINKS.email) {
    contact.href = `mailto:${LINKS.email}`;
    contact.removeAttribute("target");
    contact.removeAttribute("rel");
  } else if (LINKS.github) {
    contact.href = LINKS.github;
  } else {
    contact.setAttribute("aria-disabled", "true");
    contact.removeAttribute("href");
    contact.title = "Set LINKS.email in ui.js";
  }
})();
