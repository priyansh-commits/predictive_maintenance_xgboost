(() => {
  "use strict";

  /* ------------------------------------------------------------------
   * Config
   * ------------------------------------------------------------------ */
  const DEFAULT_API = "https://opulent-fortnight-x5gv6j94v4p3p6jj-8000.app.github.dev/";
  const KEY_API = "pm.apiBase";
  const KEY_HISTORY = "pm.history.v1";
  const MAX_RECORDS = 500;

  // Mirrors the Pydantic constraints in the FastAPI model.
  const RULES = {
    air_temperature:     { label: "Air temperature",     min: 200, strict: true,  msg: "Must be above 200 K" },
    process_temperature: { label: "Process temperature", min: 200, strict: true,  msg: "Must be above 200 K" },
    rotational_speed:    { label: "Rotational speed",    min: 700, strict: true,  msg: "Must be above 700 rpm" },
    torque:              { label: "Torque",              min: 0,   strict: true,  msg: "Must be above 0 Nm" },
    tool_wear:           { label: "Tool wear",           min: 0,   strict: false, msg: "Must be 0 or more" },
  };

  const PRESETS = {
    normal:     { machine_type: "L", air_temperature: 298.1, process_temperature: 308.6, rotational_speed: 1551, torque: 42.8, tool_wear: 0 },
    wear:       { machine_type: "M", air_temperature: 300,   process_temperature: 309.5, rotational_speed: 1500, torque: 40,   tool_wear: 220 },
    overstrain: { machine_type: "L", air_temperature: 300,   process_temperature: 310,   rotational_speed: 1350, torque: 65,   tool_wear: 215 },
  };

  /* ------------------------------------------------------------------
   * Elements
   * ------------------------------------------------------------------ */
  const $ = (id) => document.getElementById(id);

  const el = {
    form: $("predictForm"),
    submit: $("submitBtn"),
    apiBase: $("apiBase"),
    saveApi: $("saveApi"),
    apiStatus: $("apiStatus"),
    apiStatusText: $("apiStatusText"),

    resultEmpty: $("resultEmpty"),
    resultError: $("resultError"),
    errorTitle: $("errorTitle"),
    errorBody: $("errorBody"),
    resultBody: $("resultBody"),
    probValue: $("probValue"),
    verdict: $("verdict"),
    gauge: $("gauge"),
    gaugeFill: $("gaugeFill"),
    gaugeThreshold: $("gaugeThreshold"),
    gaugeThresholdLabel: $("gaugeThresholdLabel"),
    riskBadge: $("riskBadge"),
    thresholdValue: $("thresholdValue"),
    deltaTemp: $("deltaTemp"),
    powerValue: $("powerValue"),
    mismatchNote: $("mismatchNote"),

    historyCount: $("historyCount"),
    historyEmpty: $("historyEmpty"),
    tableWrap: $("tableWrap"),
    historyBody: $("historyBody"),
    historyHint: $("historyHint"),
    exportBtn: $("exportBtn"),
    clearBtn: $("clearBtn"),
  };

  /* ------------------------------------------------------------------
   * State and storage
   * ------------------------------------------------------------------ */
  let apiBase = loadApiBase();
  let history = loadHistory();

  function loadApiBase() {
    try {
      return localStorage.getItem(KEY_API) || DEFAULT_API;
    } catch {
      return DEFAULT_API;
    }
  }

  function saveApiBase(value) {
    try { localStorage.setItem(KEY_API, value); } catch { /* storage unavailable */ }
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(KEY_HISTORY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(KEY_HISTORY, JSON.stringify(history));
    } catch {
      /* quota or privacy mode: history still works for this session */
    }
  }

  const normaliseBase = (url) => url.trim().replace(/\/+$/, "");

  /* ------------------------------------------------------------------
   * API
   * ------------------------------------------------------------------ */
 async function checkApi() {
  setStatus("checking", "Checking API");
  try {
    const res = await fetch(`${apiBase}/`, { method: "GET" });
    const data = await res.json();
    if (!res.ok || !data.message) throw new Error("Not the prediction API");
    setStatus("online", "API online");
  } catch {
    setStatus("offline", "API unreachable");
  }
}

  function setStatus(state, text) {
    el.apiStatus.dataset.state = state;
    el.apiStatusText.textContent = text;
  }

  async function requestPrediction(payload) {
    let res;
    try {
      res = await fetch(`${apiBase}/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new ApiError(
        "Could not reach the API",
        `No response from ${apiBase}.\nCheck that the server is running (uvicorn main:app --reload) and that the URL in API settings is correct.`
      );
    }

    let data = null;
    try { data = await res.json(); } catch { /* non-JSON body */ }

    if (!res.ok) {
      throw new ApiError(`Request failed (${res.status})`, describeError(res.status, data));
    }
    return data;
  }

  function describeError(status, data) {
    if (!data || data.detail === undefined) return "The server returned an unexpected response.";
    const { detail } = data;

    // FastAPI validation errors (422) come back as a list.
    if (Array.isArray(detail)) {
      return detail
        .map((d) => {
          const field = Array.isArray(d.loc) ? d.loc.slice(1).join(".") : "input";
          return `${field}: ${d.msg}`;
        })
        .join("\n");
    }
    return String(detail);
  }

  class ApiError extends Error {
    constructor(title, body) {
      super(title);
      this.title = title;
      this.body = body;
    }
  }

  /* ------------------------------------------------------------------
   * Form
   * ------------------------------------------------------------------ */
  function readForm() {
    const fd = new FormData(el.form);
    const values = { Type: fd.get("machine_type") };
    for (const name of Object.keys(RULES)) {
      const raw = String(fd.get(name) ?? "").trim();
      values[name] = raw === "" ? NaN : Number(raw);
    }
    return values;
  }

  function validate(values) {
    let valid = true;
    for (const [name, rule] of Object.entries(RULES)) {
      const field = $(name).closest(".field");
      const hint = $(`hint_${name}`);
      const v = values[name];
      const ok = Number.isFinite(v) && (rule.strict ? v > rule.min : v >= rule.min);

      field.classList.toggle("has-error", !ok);
      field.querySelector("input").setAttribute("aria-invalid", String(!ok));
      hint.textContent = !Number.isFinite(v) ? "Enter a number" : rule.msg;
      if (!ok) valid = false;
    }
    return valid;
  }

  function fillForm(values) {
    el.form.querySelector(`input[name="machine_type"][value="${values.machine_type}"]`).checked = true;
    for (const name of Object.keys(RULES)) $(name).value = values[name];
    validate(readForm());
  }

  /* ------------------------------------------------------------------
   * Rendering: result
   * ------------------------------------------------------------------ */
  const fmtPct = (p, digits = 1) => `${(p * 100).toFixed(digits)}`;
  const fmtNum = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });

  function showEmpty() {
    el.resultEmpty.hidden = false;
    el.resultError.hidden = true;
    el.resultBody.hidden = true;
  }

  function showError(title, body) {
    el.resultEmpty.hidden = true;
    el.resultBody.hidden = true;
    el.resultError.hidden = false;
    el.errorTitle.textContent = title;
    el.errorBody.textContent = body;
  }

  function showResult(input, result) {
    el.resultEmpty.hidden = true;
    el.resultError.hidden = true;
    el.resultBody.hidden = false;

    const p = result.failure_probability;
    const failed = result.prediction === 1;
    const risk = result.risk_level;

    el.probValue.textContent = fmtPct(p);
    el.verdict.textContent = result.verdict;
    el.verdict.dataset.failure = String(failed);

    el.gauge.dataset.risk = risk;
    el.gaugeThreshold.style.left = `${result.threshold_used * 100}%`;
    el.gaugeThresholdLabel.textContent = `Threshold ${fmtPct(result.threshold_used, 0)}%`;
    // Reset first so the bar animates from zero on every new result.
    el.gaugeFill.style.width = "0%";
    requestAnimationFrame(() => {
      el.gaugeFill.style.width = `${Math.min(p * 100, 100)}%`;
    });

    el.riskBadge.textContent = risk.charAt(0).toUpperCase() + risk.slice(1);
    el.riskBadge.dataset.risk = risk;
    el.thresholdValue.textContent = `${fmtPct(result.threshold_used, 0)}%`;
    el.deltaTemp.textContent = `${fmtNum(input.process_temperature - input.air_temperature)} K`;
    el.powerValue.textContent = fmtNum(input.torque * input.rotational_speed);

    el.mismatchNote.hidden = !(failed && risk === "low");
  }

  /* ------------------------------------------------------------------
   * Rendering: history
   * ------------------------------------------------------------------ */
  function renderHistory() {
    const count = history.length;
    el.historyCount.textContent = count;
    el.historyEmpty.hidden = count > 0;
    el.tableWrap.hidden = count === 0;
    el.historyHint.hidden = count === 0;
    el.exportBtn.disabled = count === 0;
    el.clearBtn.disabled = count === 0;

    el.historyBody.replaceChildren();

    // Newest first
    for (let i = history.length - 1; i >= 0; i--) {
      const rec = history[i];
      const tr = document.createElement("tr");
      tr.tabIndex = 0;
      tr.dataset.id = rec.id;
      tr.title = "Load these readings into the form";

      addCell(tr, new Date(rec.timestamp).toLocaleString(undefined, {
        day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
      }));
      addCell(tr, rec.input.machine_type);
      addCell(tr, fmtNum(rec.input.air_temperature), "num");
      addCell(tr, fmtNum(rec.input.process_temperature), "num");
      addCell(tr, fmtNum(rec.input.rotational_speed), "num");
      addCell(tr, fmtNum(rec.input.torque), "num");
      addCell(tr, fmtNum(rec.input.tool_wear), "num");
      addCell(tr, `${fmtPct(rec.result.failure_probability)}%`, "num");

      const riskTd = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = "risk";
      badge.dataset.risk = rec.result.risk_level;
      badge.textContent = rec.result.risk_level;
      riskTd.appendChild(badge);
      tr.appendChild(riskTd);

      const verdictTd = addCell(tr, rec.result.verdict, "verdict-cell");
      verdictTd.dataset.failure = String(rec.result.prediction === 1);

      el.historyBody.appendChild(tr);
    }
  }

  function addCell(tr, text, className) {
    const td = document.createElement("td");
    td.textContent = text;
    if (className) td.className = className;
    tr.appendChild(td);
    return td;
  }

  function addRecord(input, result) {
    history.push({
      id: (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()),
      timestamp: new Date().toISOString(),
      input,
      result,
    });
    if (history.length > MAX_RECORDS) history = history.slice(-MAX_RECORDS);
    saveHistory();
    renderHistory();
  }

  /* ------------------------------------------------------------------
   * Export
   * ------------------------------------------------------------------ */
  function exportJson() {
    const payload = {
      exported_at: new Date().toISOString(),
      api_base: apiBase,
      count: history.length,
      records: history,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `predictions-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  /* ------------------------------------------------------------------
   * Events
   * ------------------------------------------------------------------ */
  el.form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const values = readForm();
    if (!validate(values)) return;

    el.submit.disabled = true;
    el.submit.textContent = "Predicting…";

    try {
      const result = await requestPrediction(values);
      showResult(values, result);
      addRecord(values, result);
      setStatus("online", "API online");
    } catch (err) {
      if (err instanceof ApiError) {
        showError(err.title, err.body);
      } else {
        showError("Something went wrong", String(err.message || err));
      }
      if (err instanceof ApiError && err.title === "Could not reach the API") {
        setStatus("offline", "API unreachable");
      }
    } finally {
      el.submit.disabled = false;
      el.submit.textContent = "Predict failure risk";
    }
  });

  el.form.addEventListener("reset", () => {
    // Let the browser restore defaults, then clear validation state.
    setTimeout(() => {
      validate(readForm());
      showEmpty();
    }, 0);
  });

  el.form.addEventListener("input", (e) => {
    if (e.target.matches('input[type="number"]')) validate(readForm());
  });

  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => fillForm(PRESETS[btn.dataset.preset]));
  });

  el.saveApi.addEventListener("click", () => {
    const value = normaliseBase(el.apiBase.value);
    if (!/^https?:\/\//i.test(value)) {
      el.apiBase.setCustomValidity("Enter a URL starting with http:// or https://");
      el.apiBase.reportValidity();
      return;
    }
    el.apiBase.setCustomValidity("");
    apiBase = value;
    saveApiBase(apiBase);
    checkApi();
  });

  el.historyBody.addEventListener("click", (e) => {
    const row = e.target.closest("tr");
    if (row) loadRecord(row.dataset.id);
  });

  el.historyBody.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const row = e.target.closest("tr");
    if (!row) return;
    e.preventDefault();
    loadRecord(row.dataset.id);
  });

  function loadRecord(id) {
    const rec = history.find((r) => r.id === id);
    if (!rec) return;
    fillForm(rec.input);
    showResult(rec.input, rec.result);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  el.exportBtn.addEventListener("click", exportJson);

  el.clearBtn.addEventListener("click", () => {
    if (!history.length) return;
    if (!window.confirm(`Delete all ${history.length} saved predictions? Export first if you want a copy.`)) return;
    history = [];
    saveHistory();
    renderHistory();
  });

  /* ------------------------------------------------------------------
   * Init
   * ------------------------------------------------------------------ */
  el.apiBase.value = apiBase;
  renderHistory();
  checkApi();
})();