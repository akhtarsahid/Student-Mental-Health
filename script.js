const API_URL = "https://student-mental-health-5.onrender.com/predict";
const TIMEOUT_MS = 15000;
const NUMBER_FIELDS = [
  "Age",
  "Avg_Daily_Usage_Hours",
  "Daily_Unlocks",
  "Study_Hours",
  "Physical_Activity_Hours",
  "Sleep_Hours_Per_Night",
];

const HISTORY_KEY = "mindtrack-history";
const MIN_LOADING_MS = 700; // keeps the animation visible on very fast replies

const form = document.getElementById("predictForm");
const submitBtn = document.getElementById("submitBtn");
const $ = (id) => document.getElementById(id);
const states = ["idle", "loading", "success", "failure"];
let controller = null;
let history = loadHistory();

function loadHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    // storage blocked: the graph still works until the page is closed
  }
}

function showState(name) {
  states.forEach((id) => ($(id).hidden = id !== name));
}

function setLoading(isLoading) {
  submitBtn.disabled = isLoading;
  submitBtn.textContent = isLoading ? "⏳ Predicting..." : "✨ Predict score";
}

function setFieldError(name, message) {
  const error = form.querySelector(`[data-for="${name}"]`);
  if (!error) return false;
  error.textContent = message;
  const input = $(name);
  if (input) input.classList.toggle("invalid", Boolean(message));
  return true;
}

function validateForm() {
  const invalid = [];
  form.querySelectorAll("input[name]").forEach((input) => {
    const v = input.validity;
    let message = "";
    if (v.valueMissing || v.badInput)
      message =
        input.type === "radio" ? "Please choose one." : "Please enter a value.";
    else if (v.rangeUnderflow) message = `Minimum is ${input.min}.`;
    else if (v.rangeOverflow) message = `Maximum is ${input.max}.`;
    else if (v.stepMismatch) message = "Please enter a whole number.";
    setFieldError(input.name, message);
    if (message) invalid.push(input);
  });
  if (invalid.length) invalid[0].focus();
  return invalid.length === 0;
}

function getPayload() {
  const data = Object.fromEntries(new FormData(form));
  NUMBER_FIELDS.forEach((name) => (data[name] = Number(data[name])));
  return data;
}

// FastAPI sends validation errors (422) as a list in "detail"
function handleValidationErrors(detail) {
  if (!Array.isArray(detail)) return "The server rejected the input.";
  const others = [];
  detail.forEach(({ loc, msg }) => {
    const name = loc[loc.length - 1];
    if (!setFieldError(name, msg)) others.push(msg);
  });
  return others.join(" ") || "Please correct the highlighted fields.";
}

async function requestPrediction(payload) {
  controller = new AbortController();
  const timer = setTimeout(() => controller.abort("timeout"), TIMEOUT_MS);
  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);

    if (response.status === 422)
      throw new Error(handleValidationErrors(body?.detail));
    if (!response.ok)
      throw new Error(
        `Server error (${response.status}). Check the API terminal.`,
      );
    if (typeof body?.Mental_Health_Score !== "number")
      throw new Error("Unexpected response from the API.");
    return body.Mental_Health_Score;
  } finally {
    clearTimeout(timer);
  }
}

function showScore(score, previous) {
  $("score").textContent = score.toFixed(2);
  $("gauge").style.setProperty(
    "--value",
    Math.min(Math.max(score, 0), 10) * 10,
  );
  const diff = previous === undefined ? null : score - previous;
  $("change").textContent =
    diff === null
      ? "Your first check is saved."
      : Math.abs(diff) < 0.005
        ? "➖ Same as last time"
        : `${diff > 0 ? "🔼" : "🔽"} ${Math.abs(diff).toFixed(2)} ${diff > 0 ? "higher" : "lower"} than last time`;
  showState("success");
}

function showError(message) {
  $("errorMessage").textContent = message;
  showState("failure");
}

function svg(tag, attributes, text) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.entries(attributes).forEach(([key, value]) =>
    element.setAttribute(key, value),
  );
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderHistory() {
  const chart = $("chart");
  const scores = history.map((item) => item.score);
  const y = (score) => 160 - Math.min(Math.max(score, 0), 10) * 15;
  const x = (i) =>
    scores.length === 1 ? 170 : 35 + (i * 270) / (scores.length - 1);

  $("statCount").textContent = scores.length;
  $("statAvg").textContent = scores.length
    ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2)
    : "-";
  $("statBest").textContent = scores.length
    ? Math.max(...scores).toFixed(2)
    : "-";

  chart.replaceChildren();
  [0, 2.5, 5, 7.5, 10].forEach((value) => {
    chart.append(svg("line", { x1: 30, x2: 312, y1: y(value), y2: y(value) }));
    chart.append(svg("text", { x: 4, y: y(value) + 3 }, value));
  });

  if (!scores.length) {
    chart.append(
      svg("text", { x: 170, y: 80, "text-anchor": "middle" }, "No results yet"),
    );
    return;
  }
  chart.append(
    svg("polyline", {
      points: scores.map((s, i) => `${x(i)},${y(s)}`).join(" "),
    }),
  );
  history.forEach((item, i) => {
    const dot = svg("circle", { cx: x(i), cy: y(item.score), r: 5 });
    dot.append(svg("title", {}, `${item.score.toFixed(2)} on ${item.time}`));
    chart.append(dot);
    chart.append(
      svg("text", { x: x(i), y: 175, "text-anchor": "middle" }, i + 1),
    );
  });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!validateForm()) return;

  setLoading(true);
  showState("loading");
  document
    .querySelector(".result")
    .scrollIntoView({ behavior: "smooth", block: "nearest" });
  const delay = new Promise((resolve) => setTimeout(resolve, MIN_LOADING_MS));

  try {
    const score = await requestPrediction(getPayload());
    const request = controller;
    await delay;
    if (request.signal.aborted) return; // form was reset meanwhile
    const previous = history.at(-1)?.score;
    history = [...history, { score, time: new Date().toLocaleString() }].slice(
      -10,
    );
    saveHistory();
    renderHistory();
    showScore(score, previous);
  } catch (error) {
    if (controller.signal.aborted) {
      if (controller.signal.reason === "timeout")
        showError("The request timed out. Please try again.");
    } else if (error instanceof TypeError) {
      showError(
        "Cannot reach the API. Make sure uvicorn is running and the page is opened on port 5500.",
      );
    } else {
      showError(error.message);
    }
  } finally {
    setLoading(false);
  }
});

// keep each slider and its number box in step
form.addEventListener("input", ({ target }) => {
  if (target.dataset.sync) $(target.dataset.sync).value = target.value;
  else if (target.type === "number")
    form.querySelector(`[data-sync="${target.id}"]`).value = target.value;
  setFieldError(target.dataset.sync || target.name, "");
});

form.addEventListener("reset", () => {
  controller?.abort("reset");
  form
    .querySelectorAll("[data-for]")
    .forEach((el) => setFieldError(el.dataset.for, ""));
  setLoading(false);
  showState("idle");
});

$("clearBtn").addEventListener("click", () => {
  if (!confirm("Delete all saved results?")) return;
  history = [];
  saveHistory();
  renderHistory();
});

renderHistory();
