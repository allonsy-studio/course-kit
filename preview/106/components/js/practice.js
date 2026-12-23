// assets/scripts/practice.js
var { t } = window.ckCopy;
var normalize = (value) => value.toLowerCase().replaceAll(/[<>/]/g, "").replaceAll(/[·,;|]+/g, " ").replaceAll(/\s+/g, " ").trim();
window.practice = { normalize };
var rootOf = (element) => element.closest("[data-worksheet]");
var questionsIn = (root, scope) => {
  const region = root.matches(scope) ? root : root.querySelector(scope);
  return [...region?.querySelectorAll(".question") ?? []];
};
var checkedValue = (question, name) => {
  const input = question.querySelector(`input[name="${name}"]:checked`);
  return input ? input.value : null;
};
var mark = (element, correct) => {
  if (!element) return;
  element.dataset.mark = correct ? "right" : "wrong";
  const key = element.querySelector(".answer-key");
  if (key) key.hidden = correct;
};
var clearMarks = (question) => {
  for (const marked of question.querySelectorAll("[data-mark]")) delete marked.dataset.mark;
  for (const key of question.querySelectorAll(".answer-key")) key.hidden = true;
};
var registry = window.ckPractice ??= { kinds: {} };
var kinds = () => registry.kinds;
var STATUS_TONE = { right: "success", wrong: "error", partial: "warning", unattempted: "muted" };
var STATUS_KEY = {
  unattempted: "statusUnattempted",
  answered: "statusAnswered",
  right: "statusRight",
  wrong: "statusWrong",
  partial: "statusPartial",
  self: "statusSelf"
};
var isGradable = (question) => typeof kinds()[question.dataset.kind]?.grade === "function";
var hasValue = (question) => [...question.querySelectorAll("input[type='radio']")].some((input) => input.checked) || [...question.querySelectorAll("input[type='text'], select")].some((control) => control.value.trim() !== "");
var setState = (question, state) => {
  question.dataset.state = state;
  question.style.setProperty("--tone", STATUS_TONE[state] ?? "muted");
};
function clearFeedback(question) {
  clearMarks(question);
  const feedback = question.querySelector(".feedback");
  feedback.hidden = true;
  feedback.textContent = "";
  question.querySelector(".why").hidden = true;
}
function check(question) {
  if (!isGradable(question)) {
    const reveal = question.querySelector("[data-reveal]");
    if (reveal) reveal.open = true;
    return "self";
  }
  const { kind, question: id } = question.dataset;
  clearMarks(question);
  const { answered, right, total, blank } = kinds()[kind].grade(question, JSON.parse(question.dataset.answers ?? "{}"), id, helpers);
  const feedback = question.querySelector(".feedback");
  const why = question.querySelector(".why");
  feedback.hidden = false;
  if (!answered) {
    setState(question, "unattempted");
    feedback.textContent = t("worksheet", "feedbackUnattempted");
    why.hidden = true;
    return "unattempted";
  }
  const wrong = total - right - blank > 0;
  const state = right === total ? "right" : wrong ? "wrong" : "partial";
  setState(question, state);
  feedback.textContent = state === "right" ? total > 1 ? t("worksheet", "feedbackRightAll", { total }) : t("worksheet", "feedbackRight") : t("worksheet", "feedbackParts", { right, total }) + (blank > 0 ? t("common", "sep") + t("worksheet", "feedbackBlank", { count: blank }) : "");
  why.hidden = false;
  return state;
}
function reset(question) {
  clearFeedback(question);
  for (const input of question.querySelectorAll("input[type='radio']")) input.checked = false;
  for (const input of question.querySelectorAll("input[type='text']")) input.value = "";
  for (const select of question.querySelectorAll("select")) select.value = "";
  for (const row of question.querySelectorAll("[data-dropped], [data-over]")) {
    delete row.dataset.dropped;
    delete row.dataset.over;
  }
  markUsedWords(question);
  for (const details of question.querySelectorAll("[data-reveal]")) details.open = false;
  setState(question, isGradable(question) ? "unattempted" : "self");
}
function syncNav(root) {
  for (const question of questionsIn(root, "#worksheet")) {
    const item = root.querySelector(`[data-nav-for="${question.dataset.question}"]`);
    if (!item) continue;
    const state = question.dataset.state ?? "unattempted";
    item.dataset.state = state;
    const status = item.querySelector(".nav-status");
    if (status) status.textContent = t("worksheet", STATUS_KEY[state]);
  }
}
var PREFIX = "ck-ws:v1:";
var hashOf = (text) => {
  let hash = 5381;
  for (const char of text) hash = (hash << 5) + hash + char.codePointAt(0) | 0;
  return (hash >>> 0).toString(36);
};
var storageKey = (root, question) => `${PREFIX}${root.dataset.storageId}:${question.dataset.question}`;
var storageGet = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
var storageSet = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
  }
};
var storageRemove = (key) => {
  try {
    localStorage.removeItem(key);
  } catch {
  }
};
function collect(question) {
  const answers = {};
  for (const input of question.querySelectorAll("input[type='radio']:checked")) answers[input.name] = input.value;
  for (const [tag, selector] of [
    ["select", "select"],
    ["text", "input[type='text']"]
  ]) {
    for (const [index, control] of [...question.querySelectorAll(selector)].entries()) {
      if (control.value.trim() !== "") answers[`${tag}:${control.dataset.blank ?? index}`] = control.value;
    }
  }
  return answers;
}
function apply(question, answers) {
  for (const [key, value] of Object.entries(answers)) {
    const [tag, blank] = key.split(":");
    if (blank === void 0) {
      const input = [...question.querySelectorAll("input[type='radio']")].find((item) => item.name === key && item.value === value);
      if (input) input.checked = true;
      continue;
    }
    const selector = tag === "select" ? "select" : "input[type='text']";
    const controls = [...question.querySelectorAll(selector)];
    const control = controls.find((item) => item.dataset.blank === blank) ?? controls[Number(blank)];
    if (control) control.value = value;
  }
  markUsedWords(question);
}
function save(root, question, checked = false) {
  const answers = collect(question);
  const key = storageKey(root, question);
  if (!Object.keys(answers).length) return storageRemove(key);
  storageSet(key, JSON.stringify({ v: 1, h: hashOf(question.dataset.answers ?? ""), t: Date.now(), checked, a: answers }));
}
function restore(root) {
  let newest = 0;
  for (const question of questionsIn(root, "#worksheet")) {
    if (!isGradable(question)) continue;
    const key = storageKey(root, question);
    const raw = storageGet(key);
    if (raw === null) continue;
    let saved;
    try {
      saved = JSON.parse(raw);
    } catch {
      saved = null;
    }
    if (saved?.v !== 1 || saved.h !== hashOf(question.dataset.answers ?? "") || typeof saved.a !== "object") {
      storageRemove(key);
      continue;
    }
    apply(question, saved.a);
    newest = Math.max(newest, saved.t ?? 0);
    if (saved.checked) check(question);
    else setState(question, hasValue(question) ? "answered" : "unattempted");
  }
  return newest;
}
function prune() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("ck-ws:") && !key.startsWith(PREFIX)) localStorage.removeItem(key);
    }
  } catch {
  }
}
var tallyFor = (root, scope) => root.querySelector(`[data-tally="${scope}"]`);
function counts(questions) {
  const found = { right: 0, wrong: 0, partial: 0, unattempted: 0, self: 0, total: 0 };
  for (const question of questions) {
    if (!isGradable(question)) {
      found.self += 1;
      continue;
    }
    found.total += 1;
    const state = question.dataset.state;
    if (state in found) found[state] += 1;
    else found.unattempted += 1;
  }
  return found;
}
function tallyText(found) {
  const parts = [t("worksheet", "tallyCorrect", { right: found.right, total: found.total })];
  if (found.wrong) parts.push(t("worksheet", "tallyWrong", { count: found.wrong }));
  if (found.partial) parts.push(t("worksheet", "tallyPartial", { count: found.partial }));
  if (found.unattempted) parts.push(t("worksheet", "tallyUnattempted", { count: found.unattempted }));
  if (found.self) parts.push(t("worksheet", "tallySelf", { count: found.self }));
  return parts.join(t("common", "sep"));
}
function topicSummary(root, panel, before) {
  panel.querySelector("[data-topic-summary]")?.remove();
  const rows = [...root.querySelectorAll(".practice-section")].map((section) => {
    const graded = [...section.querySelectorAll(".question")].filter(isGradable);
    const row = document.createElement("p");
    const link = document.createElement("a");
    link.href = `#${section.id}`;
    link.textContent = section.querySelector("h2 span:last-child")?.textContent ?? section.id;
    const right = graded.filter((question) => question.dataset.state === "right").length;
    row.append(link, " ", t("worksheet", "topicScore", { right, total: graded.length }));
    return row;
  });
  if (rows.length < 2) return;
  const wrap = document.createElement("div");
  wrap.dataset.topicSummary = "";
  wrap.className = "topic-summary";
  const heading = document.createElement("h3");
  heading.textContent = t("worksheet", "resultsByTopic");
  wrap.append(heading, ...rows);
  before.before(wrap);
}
function summarize(root, found, questions) {
  const panel = root.querySelector("[data-summary]");
  if (!panel) return;
  panel.querySelector("[data-score]").textContent = String(found.right);
  panel.querySelector("[data-score-of]").textContent = t("worksheet", "scoreOf", { total: found.total });
  const list = panel.querySelector("[data-summary-list]");
  list.replaceChildren();
  topicSummary(root, panel, list);
  for (const question of questions) {
    const status = isGradable(question) ? question.dataset.state ?? "unattempted" : "self";
    const item = document.createElement("li");
    item.dataset.status = status;
    if (STATUS_TONE[status]) item.style.setProperty("--tone", STATUS_TONE[status]);
    const chip = document.createElement("span");
    chip.className = "chip";
    const link = document.createElement("a");
    link.href = `#q-${question.dataset.question}`;
    link.textContent = question.dataset.question;
    const label = document.createElement("span");
    label.textContent = t("worksheet", STATUS_KEY[status]);
    chip.append(link, " ", label);
    item.append(chip);
    list.append(item);
  }
  panel.querySelector("[data-retry]").hidden = !(found.wrong || found.partial || found.unattempted);
  panel.hidden = false;
  const heading = panel.querySelector("h2");
  heading.tabIndex = -1;
  heading.focus();
}
var hideSummary = (root) => {
  const panel = root.querySelector("[data-summary]");
  if (panel) panel.hidden = true;
};
var prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
document.addEventListener("click", (event) => {
  const checkButton = event.target.closest("[data-check]");
  if (checkButton) {
    const root = rootOf(checkButton);
    const scope = checkButton.dataset.check;
    const resultsPanel = root.querySelector("[data-summary]");
    if (scope === "#worksheet" && resultsPanel && !resultsPanel.hidden) {
      resultsPanel.hidden = true;
      return;
    }
    const questions = questionsIn(root, scope);
    for (const question of questions) {
      check(question);
      if (isGradable(question)) save(root, question, true);
    }
    const found = counts(questions);
    const tally = tallyFor(root, scope);
    if (tally) tally.textContent = tallyText(found);
    if (scope === "#worksheet") summarize(root, found, questions);
    syncNav(root);
    return;
  }
  const oneButton = event.target.closest("[data-check-one]");
  if (oneButton) {
    const root = rootOf(oneButton);
    const question = oneButton.closest(".question");
    check(question);
    if (isGradable(question)) save(root, question, true);
    syncNav(root);
    return;
  }
  const retryButton = event.target.closest("[data-retry]");
  if (retryButton) {
    const root = rootOf(retryButton);
    const questions = questionsIn(root, retryButton.dataset.retry);
    const found = counts(questions);
    for (const question of questions) {
      if (question.dataset.state !== "wrong" && question.dataset.state !== "partial") continue;
      reset(question);
      storageRemove(storageKey(root, question));
    }
    hideSummary(root);
    const tally = tallyFor(root, retryButton.dataset.retry);
    if (tally) tally.textContent = t("worksheet", "retryCount", { count: found.wrong + found.partial + found.unattempted });
    syncNav(root);
    const first = questions.find((question) => isGradable(question) && question.dataset.state !== "right");
    const control = first?.querySelector("input, select, textarea");
    if (control) {
      control.focus();
      control.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
    return;
  }
  const resetButton = event.target.closest("[data-reset]");
  if (resetButton) {
    if (!window.confirm(resetButton.dataset.confirm)) return;
    const root = rootOf(resetButton);
    const scope = resetButton.dataset.reset;
    for (const question of questionsIn(root, scope)) {
      reset(question);
      storageRemove(storageKey(root, question));
    }
    const tally = tallyFor(root, scope);
    if (tally) tally.textContent = "";
    hideSummary(root);
    if (scope === "#worksheet") {
      const note = root.querySelector("[data-restore-note]");
      if (note) note.hidden = true;
    }
    syncNav(root);
  }
});
var onEdit = (event) => {
  const question = event.target.closest?.(".question");
  if (!question || !isGradable(question)) return;
  const root = rootOf(question);
  if (!root) return;
  clearFeedback(question);
  setState(question, hasValue(question) ? "answered" : "unattempted");
  save(root, question, false);
  syncNav(root);
};
document.addEventListener("input", onEdit);
document.addEventListener("change", onEdit);
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  for (const open of document.querySelectorAll(".cite[open]")) open.open = false;
});
var DROPPED_MS = 700;
function markUsedWords(question) {
  const bank = question.querySelectorAll(".word-bank .word[data-word]");
  if (!bank.length) return;
  const typed = [...question.querySelectorAll(".blanks input[type='text']")].flatMap((input) => normalize(input.value).split(" ")).filter(Boolean);
  for (const word of bank) {
    if (typed.includes(normalize(word.dataset.word))) word.dataset.used = "";
    else delete word.dataset.used;
  }
}
function dragDrop(question) {
  for (const chip of question.querySelectorAll('[draggable="true"][data-letter], [draggable="true"][data-word]')) {
    const payload = chip.dataset.letter ?? chip.dataset.word;
    chip.addEventListener("dragstart", (event) => {
      event.dataTransfer.setData("text/plain", payload);
      event.dataTransfer.effectAllowed = "copy";
      chip.dataset.dragging = "";
    });
    chip.addEventListener("dragend", () => delete chip.dataset.dragging);
  }
  for (const row of question.querySelectorAll("[data-drop]")) {
    row.addEventListener("dragover", (event) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      row.dataset.over = "";
    });
    row.addEventListener("dragleave", (event) => {
      if (!row.contains(event.relatedTarget)) delete row.dataset.over;
    });
    row.addEventListener("drop", (event) => {
      event.preventDefault();
      delete row.dataset.over;
      const dropped = event.dataTransfer.getData("text/plain");
      if (!dropped || !applyDrop(row, dropped)) return;
      row.dataset.dropped = "";
      setTimeout(() => delete row.dataset.dropped, DROPPED_MS);
      markUsedWords(row.closest(".question"));
    });
  }
}
function applyDrop(row, dropped) {
  const select = row.querySelector("select");
  if (select) {
    if (![...select.options].some((option) => option.value === dropped)) return false;
    select.value = dropped;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  const input = row.querySelector("input[type='text']");
  if (!input) return false;
  const current = input.value.trim();
  if (normalize(current).split(" ").includes(normalize(dropped))) return false;
  input.value = current ? `${current}, ${dropped}` : dropped;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
}
function initResultsToggle(root) {
  const button = root.querySelector('[data-check="#worksheet"]');
  const panel = root.querySelector("[data-summary]");
  if (!button || !panel) return;
  const showLabel = button.textContent;
  const sync = () => {
    button.textContent = panel.hidden ? showLabel : t("worksheet", "hideResults");
    button.setAttribute("aria-expanded", String(!panel.hidden));
  };
  new MutationObserver(sync).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  sync();
}
function initTerms() {
  if (Object.hasOwn(HTMLButtonElement.prototype, "interestForElement")) return;
  const OPEN_DELAY = 400;
  const CLOSE_DELAY = 250;
  const hovering = matchMedia("(hover: hover) and (pointer: fine)");
  document.querySelectorAll("[data-worksheet] .term-bank li").forEach((item, index) => {
    const term = item.querySelector("button.term");
    const definition = item.querySelector("[popover]");
    if (!term || !definition) return;
    term.style.anchorName = `--term-${index}`;
    definition.style.positionAnchor = `--term-${index}`;
    let opening;
    let closing;
    let pinned = false;
    const isOpen = () => definition.matches(":popover-open");
    const arm = () => {
      clearTimeout(closing);
      if (!hovering.matches || isOpen()) return;
      clearTimeout(opening);
      opening = setTimeout(() => definition.showPopover(), OPEN_DELAY);
    };
    const leave = () => {
      clearTimeout(opening);
      if (pinned || !isOpen()) return;
      clearTimeout(closing);
      closing = setTimeout(() => definition.hidePopover(), CLOSE_DELAY);
    };
    term.addEventListener("pointerenter", arm);
    term.addEventListener("pointerleave", leave);
    definition.addEventListener("pointerenter", () => clearTimeout(closing));
    definition.addEventListener("pointerleave", leave);
    term.addEventListener("click", () => {
      clearTimeout(opening);
      pinned = !isOpen();
    });
    definition.addEventListener("toggle", (event) => {
      if (event.newState === "closed") pinned = false;
    });
  });
}
async function downloadPage() {
  const doc = new DOMParser().parseFromString(await (await fetch(location.pathname)).text(), "text/html");
  doc.querySelectorAll("#to-content, body > header, body > footer, script[src]").forEach((element) => element.remove());
  for (const element of doc.querySelectorAll("[href], [src]")) {
    for (const name of ["href", "src"]) {
      const value = element.getAttribute(name);
      if (value && !/^(?:#|[a-z][a-z0-9+.-]*:)/i.test(value)) element.setAttribute(name, new URL(value, location.href).href);
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([`<!doctype html>
${doc.documentElement.outerHTML}`], { type: "text/html" }));
  link.download = `${location.pathname.split("/").filter(Boolean).pop()}.html`;
  link.click();
  URL.revokeObjectURL(link.href);
}
function initEmbed() {
  if (!new URLSearchParams(location.search).has("embed")) return;
  document.documentElement.dataset.embed = "";
  const bar = document.createElement("p");
  bar.className = "embed-bar";
  const button = document.createElement("button");
  button.type = "button";
  const label = t("worksheet", "embedDownload");
  button.textContent = label;
  button.addEventListener("click", async () => {
    button.disabled = true;
    button.textContent = t("worksheet", "embedPreparing");
    try {
      await downloadPage();
      button.textContent = label;
    } catch {
      button.textContent = t("worksheet", "embedFailed");
      setTimeout(() => button.textContent = label, 4e3);
    }
    button.disabled = false;
  });
  bar.append(button, ` ${t("worksheet", "embedHint")}`);
  document.querySelector("#main-content")?.prepend(bar);
}
var helpers = { mark, checkedValue, normalize, markUsedWords, dragDrop };
function init() {
  for (const question of document.querySelectorAll(".question")) kinds()[question.dataset.kind]?.enhance?.(question, helpers);
  prune();
  for (const root of document.querySelectorAll("[data-worksheet]")) {
    for (const question of questionsIn(root, "#worksheet")) {
      if (!isGradable(question)) setState(question, "self");
      else if (!question.dataset.state) setState(question, "unattempted");
    }
    const newest = restore(root);
    const note = root.querySelector("[data-restore-note]");
    if (newest && note) {
      const when = new Intl.DateTimeFormat(document.documentElement.lang || "en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }).format(newest);
      note.textContent = t("worksheet", "restored", { when });
      note.hidden = false;
    }
    syncNav(root);
    initResultsToggle(root);
  }
  initTerms();
  initEmbed();
}
if (document.readyState === "loading" || document.readyState === "interactive") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiYXNzZXRzL3NjcmlwdHMvcHJhY3RpY2UuanMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbIi8qXG4gKiBHcmFkaW5nIGZvciBhIHByYWN0aWNlIHdvcmtzaGVldCBwYWdlIChzZWUgZG9jcy9jb21wb25lbnRzLm1kKS5cbiAqXG4gKiBQcm9ncmVzc2l2ZSBlbmhhbmNlbWVudDogdGhlIHBhZ2UgaXMgYSBjb21wbGV0ZSwgcHJpbnRhYmxlIHdvcmtzaGVldCB3aXRoXG4gKiB0aGUgc2NyaXB0IG9mZiBcdTIwMTQgZXZlcnkgY29udHJvbCBpcyBhIHJlYWwgaW5wdXQsIGFuZCB0aGUgYW5zd2VycyBzaXQgYmVoaW5kXG4gKiB0aGUgXCJTaG93IHRoZSBhbnN3ZXJcIiBkaXNjbG9zdXJlcy4gVGhpcyBmaWxlIG9ubHkgYWRkcyB0aGUgY2hlY2tpbmcuXG4gKlxuICogVGhlIGV4cGVjdGVkIGFuc3dlcnMgYXJlIHJlYWQgZnJvbSB0aGUgcmVuZGVyZWQgbWFya3VwIHJhdGhlciB0aGFuIGEgc2Vjb25kXG4gKiBjb3B5IG9mIHRoZSBkYXRhOiBlYWNoIHF1ZXN0aW9uJ3MgYGRhdGEtYW5zd2Vyc2AgYXR0cmlidXRlIGlzIHdyaXR0ZW4gYnkgdGhlXG4gKiB0ZW1wbGF0ZSBmcm9tIHRoZSBzYW1lIG9iamVjdCB0aGUgcXVlc3Rpb25zIGNvbWUgZnJvbS5cbiAqL1xuXG5jb25zdCB7IHQgfSA9IHdpbmRvdy5ja0NvcHk7XG5cbi8qKiBTdHJpcCB0aGUgZGVjb3JhdGlvbiBzdHVkZW50cyBtYXkgb3IgbWF5IG5vdCB0eXBlOiB0YWdzLCBwdW5jdHVhdGlvbiwgY2FzZS4gKi9cbmNvbnN0IG5vcm1hbGl6ZSA9ICh2YWx1ZSkgPT5cblx0dmFsdWVcblx0XHQudG9Mb3dlckNhc2UoKVxuXHRcdC5yZXBsYWNlQWxsKC9bPD4vXS9nLCBcIlwiKVxuXHRcdC5yZXBsYWNlQWxsKC9bXHUwMEI3LDt8XSsvZywgXCIgXCIpXG5cdFx0LnJlcGxhY2VBbGwoL1xccysvZywgXCIgXCIpXG5cdFx0LnRyaW0oKTtcblxuLyogZWxldmVudHkud29ya3NoZWV0cy5qcyBhbnN3ZXJzIGEgYnVpbHQgcGFnZSBmcm9tIGl0cyBvd24ga2V5IGFuZCBoYXMgdG9cbiAgIGNvbXBhcmUgdGhlIHdheSB0aGUgcGFnZSBkb2VzLiBPbmUgY29weSBvZiB0aGUgcnVsZSwgZXhlcmNpc2VkIGJ5IGJvdGguICovXG53aW5kb3cucHJhY3RpY2UgPSB7IG5vcm1hbGl6ZSB9O1xuXG4vKiogVGhlIHdvcmtzaGVldCBhIGNvbnRyb2wgb3IgcXVlc3Rpb24gYmVsb25ncyB0by4gKi9cbmNvbnN0IHJvb3RPZiA9IChlbGVtZW50KSA9PiBlbGVtZW50LmNsb3Nlc3QoXCJbZGF0YS13b3Jrc2hlZXRdXCIpO1xuXG4vKipcbiAqIEBwYXJhbSB7SFRNTEVsZW1lbnR9IHJvb3QgYSBgW2RhdGEtd29ya3NoZWV0XWAgZWxlbWVudFxuICogQHBhcmFtIHtzdHJpbmd9IHNjb3BlIGEgQ1NTIHNlbGVjdG9yIGZvciB0aGUgcmVnaW9uIHRvIGdyYWRlXG4gKi9cbmNvbnN0IHF1ZXN0aW9uc0luID0gKHJvb3QsIHNjb3BlKSA9PiB7XG5cdC8vIFRoZSB3aG9sZS13b3Jrc2hlZXQgc2NvcGUgbmFtZXMgdGhlIHJvb3QgaXRzZWxmLCB3aGljaCBxdWVyeVNlbGVjdG9yIG5ldmVyIHJldHVybnMuXG5cdGNvbnN0IHJlZ2lvbiA9IHJvb3QubWF0Y2hlcyhzY29wZSkgPyByb290IDogcm9vdC5xdWVyeVNlbGVjdG9yKHNjb3BlKTtcblx0cmV0dXJuIFsuLi4ocmVnaW9uPy5xdWVyeVNlbGVjdG9yQWxsKFwiLnF1ZXN0aW9uXCIpID8/IFtdKV07XG59O1xuXG4vKiogVGhlIGNoZWNrZWQgcmFkaW8gaW4gYSBncm91cCwgb3IgbnVsbC4gKi9cbmNvbnN0IGNoZWNrZWRWYWx1ZSA9IChxdWVzdGlvbiwgbmFtZSkgPT4ge1xuXHRjb25zdCBpbnB1dCA9IHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3IoYGlucHV0W25hbWU9XCIke25hbWV9XCJdOmNoZWNrZWRgKTtcblx0cmV0dXJuIGlucHV0ID8gaW5wdXQudmFsdWUgOiBudWxsO1xufTtcblxuLyoqIE1hcmsgYW4gZWxlbWVudCBmb3IgdGhlIGV5ZSBhcyB3ZWxsIGFzIHRoZSB0YWxseS4gKi9cbmNvbnN0IG1hcmsgPSAoZWxlbWVudCwgY29ycmVjdCkgPT4ge1xuXHRpZiAoIWVsZW1lbnQpIHJldHVybjtcblx0ZWxlbWVudC5kYXRhc2V0Lm1hcmsgPSBjb3JyZWN0ID8gXCJyaWdodFwiIDogXCJ3cm9uZ1wiO1xuXHRjb25zdCBrZXkgPSBlbGVtZW50LnF1ZXJ5U2VsZWN0b3IoXCIuYW5zd2VyLWtleVwiKTtcblx0aWYgKGtleSkga2V5LmhpZGRlbiA9IGNvcnJlY3Q7XG59O1xuXG5jb25zdCBjbGVhck1hcmtzID0gKHF1ZXN0aW9uKSA9PiB7XG5cdGZvciAoY29uc3QgbWFya2VkIG9mIHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCJbZGF0YS1tYXJrXVwiKSkgZGVsZXRlIG1hcmtlZC5kYXRhc2V0Lm1hcms7XG5cdGZvciAoY29uc3Qga2V5IG9mIHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCIuYW5zd2VyLWtleVwiKSkga2V5LmhpZGRlbiA9IHRydWU7XG59O1xuXG4vKipcbiAqIFF1ZXN0aW9uIGtpbmRzIHJlZ2lzdGVyIHRoZW1zZWx2ZXM6IGVhY2gga2luZCdzIGNvbXBvbmVudCBjYXJyaWVzIGEgc2NyaXB0IHRoYXQgc2V0c1xuICogYHdpbmRvdy5ja1ByYWN0aWNlLmtpbmRzW2tpbmRdID0geyBncmFkZShxdWVzdGlvbiwga2V5LCBpZCwgaGVscGVycyksIGVuaGFuY2U/KHF1ZXN0aW9uLCBoZWxwZXJzKSB9YC5cbiAqIFRoaXMgc2NyaXB0IHJlYWRzIHRoZSByZWdpc3RyeSB3aGVuIGl0IG5lZWRzIGl0IChhdCBhbiBldmVudCwgYW5kIG9uY2UgdGhlIHBhZ2UgaGFzIGxvYWRlZCksIHNvIGl0IGRvZXMgbm90IG1hdHRlciB3aGljaCBzY3JpcHQgbG9hZHMgZmlyc3QuXG4gKiBBIGtpbmQgd2l0aCBubyBgZ3JhZGVgLCBsaWtlIGBzZWxmY2hlY2tgLCBpcyBsZWZ0IHRvIHRoZSBzdHVkZW50LlxuICovXG5jb25zdCByZWdpc3RyeSA9ICh3aW5kb3cuY2tQcmFjdGljZSA/Pz0geyBraW5kczoge30gfSk7XG5jb25zdCBraW5kcyA9ICgpID0+IHJlZ2lzdHJ5LmtpbmRzO1xuXG4vKiAtLS0tIFN0YXR1cyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAqIHVuYXR0ZW1wdGVkIHwgYW5zd2VyZWQgfCByaWdodCB8IHdyb25nIHwgcGFydGlhbCB8IHNlbGYsIG9uIGBkYXRhLXN0YXRlYFxuICogb2YgdGhlIHF1ZXN0aW9uIGFuZCBvZiBpdHMgZW50cnkgaW4gdGhlIHF1ZXN0aW9uIGxpc3QuICovXG5cbi8qKiBUaGUgY2hpcCBgLS10b25lYCBmb3IgZWFjaCBzdGF0dXMgaW4gdGhlIHJlc3VsdHM7IGFueSBvdGhlciBzdGF0dXMgaXMgdGhlIG5ldXRyYWwgY2hpcC4gKi9cbmNvbnN0IFNUQVRVU19UT05FID0geyByaWdodDogXCJzdWNjZXNzXCIsIHdyb25nOiBcImVycm9yXCIsIHBhcnRpYWw6IFwid2FybmluZ1wiLCB1bmF0dGVtcHRlZDogXCJtdXRlZFwiIH07XG5cbmNvbnN0IFNUQVRVU19LRVkgPSB7XG5cdHVuYXR0ZW1wdGVkOiBcInN0YXR1c1VuYXR0ZW1wdGVkXCIsXG5cdGFuc3dlcmVkOiBcInN0YXR1c0Fuc3dlcmVkXCIsXG5cdHJpZ2h0OiBcInN0YXR1c1JpZ2h0XCIsXG5cdHdyb25nOiBcInN0YXR1c1dyb25nXCIsXG5cdHBhcnRpYWw6IFwic3RhdHVzUGFydGlhbFwiLFxuXHRzZWxmOiBcInN0YXR1c1NlbGZcIixcbn07XG5cbmNvbnN0IGlzR3JhZGFibGUgPSAocXVlc3Rpb24pID0+IHR5cGVvZiBraW5kcygpW3F1ZXN0aW9uLmRhdGFzZXQua2luZF0/LmdyYWRlID09PSBcImZ1bmN0aW9uXCI7XG5cbi8qKiBXaGV0aGVyIGFueSBwYXJ0IG9mIHRoZSBxdWVzdGlvbiBob2xkcyBhIHZhbHVlLiAqL1xuY29uc3QgaGFzVmFsdWUgPSAocXVlc3Rpb24pID0+XG5cdFsuLi5xdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiaW5wdXRbdHlwZT0ncmFkaW8nXVwiKV0uc29tZSgoaW5wdXQpID0+IGlucHV0LmNoZWNrZWQpIHx8XG5cdFsuLi5xdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiaW5wdXRbdHlwZT0ndGV4dCddLCBzZWxlY3RcIildLnNvbWUoKGNvbnRyb2wpID0+IGNvbnRyb2wudmFsdWUudHJpbSgpICE9PSBcIlwiKTtcblxuLyoqIFNldHMgdGhlIHN0YXR1cywgYW5kIHRoZSBjYXJkJ3MgYC0tdG9uZWA6IG11dGVkIHVudGlsIGl0IGlzIGNoZWNrZWQuIEBwYXJhbSB7SFRNTEVsZW1lbnR9IHF1ZXN0aW9uIEBwYXJhbSB7c3RyaW5nfSBzdGF0ZSAqL1xuY29uc3Qgc2V0U3RhdGUgPSAocXVlc3Rpb24sIHN0YXRlKSA9PiB7XG5cdHF1ZXN0aW9uLmRhdGFzZXQuc3RhdGUgPSBzdGF0ZTtcblx0cXVlc3Rpb24uc3R5bGUuc2V0UHJvcGVydHkoXCItLXRvbmVcIiwgU1RBVFVTX1RPTkVbc3RhdGVdID8/IFwibXV0ZWRcIik7XG59O1xuXG4vKiogUmVtb3ZlIHRoZSBmZWVkYmFjayBsaW5lLCBtYXJrcyBhbmQgcmV2ZWFsZWQgcmVhc29uaW5nIG9mIGEgcXVlc3Rpb24uICovXG5mdW5jdGlvbiBjbGVhckZlZWRiYWNrKHF1ZXN0aW9uKSB7XG5cdGNsZWFyTWFya3MocXVlc3Rpb24pO1xuXHRjb25zdCBmZWVkYmFjayA9IHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3IoXCIuZmVlZGJhY2tcIik7XG5cdGZlZWRiYWNrLmhpZGRlbiA9IHRydWU7XG5cdGZlZWRiYWNrLnRleHRDb250ZW50ID0gXCJcIjtcblx0cXVlc3Rpb24ucXVlcnlTZWxlY3RvcihcIi53aHlcIikuaGlkZGVuID0gdHJ1ZTtcbn1cblxuLyoqXG4gKiBHcmFkZSBvbmUgcXVlc3Rpb246IG1hcmsgaXRzIGNvbnRyb2xzLCB3cml0ZSBpdHMgZmVlZGJhY2sgbGluZSwgc2V0IGl0c1xuICogc3RhdHVzLiBRdWVzdGlvbnMgd2l0aCBubyBncmFkZXIgYXJlIGxlZnQgdG8gdGhlIHN0dWRlbnQuXG4gKiBAcGFyYW0ge0hUTUxFbGVtZW50fSBxdWVzdGlvblxuICogQHJldHVybnMge1wicmlnaHRcInxcIndyb25nXCJ8XCJwYXJ0aWFsXCJ8XCJ1bmF0dGVtcHRlZFwifFwic2VsZlwifVxuICovXG5mdW5jdGlvbiBjaGVjayhxdWVzdGlvbikge1xuXHRpZiAoIWlzR3JhZGFibGUocXVlc3Rpb24pKSB7XG5cdFx0Y29uc3QgcmV2ZWFsID0gcXVlc3Rpb24ucXVlcnlTZWxlY3RvcihcIltkYXRhLXJldmVhbF1cIik7XG5cdFx0aWYgKHJldmVhbCkgcmV2ZWFsLm9wZW4gPSB0cnVlO1xuXHRcdHJldHVybiBcInNlbGZcIjtcblx0fVxuXHRjb25zdCB7IGtpbmQsIHF1ZXN0aW9uOiBpZCB9ID0gcXVlc3Rpb24uZGF0YXNldDtcblx0Y2xlYXJNYXJrcyhxdWVzdGlvbik7XG5cdGNvbnN0IHsgYW5zd2VyZWQsIHJpZ2h0LCB0b3RhbCwgYmxhbmsgfSA9IGtpbmRzKClba2luZF0uZ3JhZGUocXVlc3Rpb24sIEpTT04ucGFyc2UocXVlc3Rpb24uZGF0YXNldC5hbnN3ZXJzID8/IFwie31cIiksIGlkLCBoZWxwZXJzKTtcblx0Y29uc3QgZmVlZGJhY2sgPSBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yKFwiLmZlZWRiYWNrXCIpO1xuXHRjb25zdCB3aHkgPSBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yKFwiLndoeVwiKTtcblx0ZmVlZGJhY2suaGlkZGVuID0gZmFsc2U7XG5cblx0aWYgKCFhbnN3ZXJlZCkge1xuXHRcdHNldFN0YXRlKHF1ZXN0aW9uLCBcInVuYXR0ZW1wdGVkXCIpO1xuXHRcdGZlZWRiYWNrLnRleHRDb250ZW50ID0gdChcIndvcmtzaGVldFwiLCBcImZlZWRiYWNrVW5hdHRlbXB0ZWRcIik7XG5cdFx0d2h5LmhpZGRlbiA9IHRydWU7XG5cdFx0cmV0dXJuIFwidW5hdHRlbXB0ZWRcIjtcblx0fVxuXG5cdGNvbnN0IHdyb25nID0gdG90YWwgLSByaWdodCAtIGJsYW5rID4gMDtcblx0Y29uc3Qgc3RhdGUgPSByaWdodCA9PT0gdG90YWwgPyBcInJpZ2h0XCIgOiB3cm9uZyA/IFwid3JvbmdcIiA6IFwicGFydGlhbFwiO1xuXHRzZXRTdGF0ZShxdWVzdGlvbiwgc3RhdGUpO1xuXHRmZWVkYmFjay50ZXh0Q29udGVudCA9XG5cdFx0c3RhdGUgPT09IFwicmlnaHRcIlxuXHRcdFx0PyB0b3RhbCA+IDFcblx0XHRcdFx0PyB0KFwid29ya3NoZWV0XCIsIFwiZmVlZGJhY2tSaWdodEFsbFwiLCB7IHRvdGFsIH0pXG5cdFx0XHRcdDogdChcIndvcmtzaGVldFwiLCBcImZlZWRiYWNrUmlnaHRcIilcblx0XHRcdDogdChcIndvcmtzaGVldFwiLCBcImZlZWRiYWNrUGFydHNcIiwgeyByaWdodCwgdG90YWwgfSkgK1xuXHRcdFx0XHQoYmxhbmsgPiAwID8gdChcImNvbW1vblwiLCBcInNlcFwiKSArIHQoXCJ3b3Jrc2hlZXRcIiwgXCJmZWVkYmFja0JsYW5rXCIsIHsgY291bnQ6IGJsYW5rIH0pIDogXCJcIik7XG5cdHdoeS5oaWRkZW4gPSBmYWxzZTtcblx0cmV0dXJuIHN0YXRlO1xufVxuXG4vKiogQ2xlYXIgb25lIHF1ZXN0aW9uIGJhY2sgdG8gdW5hdHRlbXB0ZWQuICovXG5mdW5jdGlvbiByZXNldChxdWVzdGlvbikge1xuXHRjbGVhckZlZWRiYWNrKHF1ZXN0aW9uKTtcblx0Zm9yIChjb25zdCBpbnB1dCBvZiBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiaW5wdXRbdHlwZT0ncmFkaW8nXVwiKSkgaW5wdXQuY2hlY2tlZCA9IGZhbHNlO1xuXHRmb3IgKGNvbnN0IGlucHV0IG9mIHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCJpbnB1dFt0eXBlPSd0ZXh0J11cIikpIGlucHV0LnZhbHVlID0gXCJcIjtcblx0Zm9yIChjb25zdCBzZWxlY3Qgb2YgcXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChcInNlbGVjdFwiKSkgc2VsZWN0LnZhbHVlID0gXCJcIjtcblx0Zm9yIChjb25zdCByb3cgb2YgcXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChcIltkYXRhLWRyb3BwZWRdLCBbZGF0YS1vdmVyXVwiKSkge1xuXHRcdGRlbGV0ZSByb3cuZGF0YXNldC5kcm9wcGVkO1xuXHRcdGRlbGV0ZSByb3cuZGF0YXNldC5vdmVyO1xuXHR9XG5cdG1hcmtVc2VkV29yZHMocXVlc3Rpb24pO1xuXHRmb3IgKGNvbnN0IGRldGFpbHMgb2YgcXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChcIltkYXRhLXJldmVhbF1cIikpIGRldGFpbHMub3BlbiA9IGZhbHNlO1xuXHRzZXRTdGF0ZShxdWVzdGlvbiwgaXNHcmFkYWJsZShxdWVzdGlvbikgPyBcInVuYXR0ZW1wdGVkXCIgOiBcInNlbGZcIik7XG59XG5cbi8qKiBNaXJyb3IgZWFjaCBxdWVzdGlvbidzIHN0YXR1cyBvbnRvIGl0cyBlbnRyeSBpbiB0aGUgcXVlc3Rpb24gbGlzdC4gKi9cbmZ1bmN0aW9uIHN5bmNOYXYocm9vdCkge1xuXHRmb3IgKGNvbnN0IHF1ZXN0aW9uIG9mIHF1ZXN0aW9uc0luKHJvb3QsIFwiI3dvcmtzaGVldFwiKSkge1xuXHRcdGNvbnN0IGl0ZW0gPSByb290LnF1ZXJ5U2VsZWN0b3IoYFtkYXRhLW5hdi1mb3I9XCIke3F1ZXN0aW9uLmRhdGFzZXQucXVlc3Rpb259XCJdYCk7XG5cdFx0aWYgKCFpdGVtKSBjb250aW51ZTtcblx0XHRjb25zdCBzdGF0ZSA9IHF1ZXN0aW9uLmRhdGFzZXQuc3RhdGUgPz8gXCJ1bmF0dGVtcHRlZFwiO1xuXHRcdGl0ZW0uZGF0YXNldC5zdGF0ZSA9IHN0YXRlO1xuXHRcdGNvbnN0IHN0YXR1cyA9IGl0ZW0ucXVlcnlTZWxlY3RvcihcIi5uYXYtc3RhdHVzXCIpO1xuXHRcdGlmIChzdGF0dXMpIHN0YXR1cy50ZXh0Q29udGVudCA9IHQoXCJ3b3Jrc2hlZXRcIiwgU1RBVFVTX0tFWVtzdGF0ZV0pO1xuXHR9XG59XG5cbi8qIC0tLS0gU2F2ZWQgYW5zd2VycyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAqIGxvY2FsU3RvcmFnZSwgb25lIGtleSBwZXIgcXVlc3Rpb246IGBjay13czp2MTo8c3RvcmFnZS1pZD46PHF1ZXN0aW9uLWlkPmAuXG4gKiBFdmVyeSBhY2Nlc3MgaXMgaW4gdHJ5L2NhdGNoOyB3aXRoIHN0b3JhZ2UgdW5hdmFpbGFibGUgKGEgcHJpdmF0ZSB3aW5kb3csXG4gKiBhIGZpbGU6Ly8gY29weSwgYW4gdXBsb2FkIHRvIEJyaWdodHNwYWNlKSB0aGUgcGFnZSB3b3JrcyBhbmQgc2F2ZXMgbm90aGluZy4gKi9cblxuY29uc3QgUFJFRklYID0gXCJjay13czp2MTpcIjtcblxuLyoqIGRqYjIsIGJhc2UgMzY6IGVub3VnaCB0byBub3RpY2UgdGhhdCBhIHF1ZXN0aW9uJ3Mga2V5IGNoYW5nZWQuICovXG5jb25zdCBoYXNoT2YgPSAodGV4dCkgPT4ge1xuXHRsZXQgaGFzaCA9IDUzODE7XG5cdGZvciAoY29uc3QgY2hhciBvZiB0ZXh0KSBoYXNoID0gKChoYXNoIDw8IDUpICsgaGFzaCArIGNoYXIuY29kZVBvaW50QXQoMCkpIHwgMDtcblx0cmV0dXJuIChoYXNoID4+PiAwKS50b1N0cmluZygzNik7XG59O1xuXG5jb25zdCBzdG9yYWdlS2V5ID0gKHJvb3QsIHF1ZXN0aW9uKSA9PiBgJHtQUkVGSVh9JHtyb290LmRhdGFzZXQuc3RvcmFnZUlkfToke3F1ZXN0aW9uLmRhdGFzZXQucXVlc3Rpb259YDtcblxuY29uc3Qgc3RvcmFnZUdldCA9IChrZXkpID0+IHtcblx0dHJ5IHtcblx0XHRyZXR1cm4gbG9jYWxTdG9yYWdlLmdldEl0ZW0oa2V5KTtcblx0fSBjYXRjaCB7XG5cdFx0cmV0dXJuIG51bGw7XG5cdH1cbn07XG5jb25zdCBzdG9yYWdlU2V0ID0gKGtleSwgdmFsdWUpID0+IHtcblx0dHJ5IHtcblx0XHRsb2NhbFN0b3JhZ2Uuc2V0SXRlbShrZXksIHZhbHVlKTtcblx0fSBjYXRjaCB7XG5cdFx0Ly8gU3RvcmFnZSBpcyB1bmF2YWlsYWJsZSBvciBmdWxsOiBub3RoaW5nIGlzIHNhdmVkLlxuXHR9XG59O1xuY29uc3Qgc3RvcmFnZVJlbW92ZSA9IChrZXkpID0+IHtcblx0dHJ5IHtcblx0XHRsb2NhbFN0b3JhZ2UucmVtb3ZlSXRlbShrZXkpO1xuXHR9IGNhdGNoIHtcblx0XHQvLyBOb3RoaW5nIHRvIHJlbW92ZS5cblx0fVxufTtcblxuLyoqIFRoZSBxdWVzdGlvbidzIGN1cnJlbnQgYW5zd2VyczogcmFkaW9zIGJ5IGBuYW1lYCwgc2VsZWN0cyBhbmQgdGV4dHMgYnkgYmxhbmsuICovXG5mdW5jdGlvbiBjb2xsZWN0KHF1ZXN0aW9uKSB7XG5cdGNvbnN0IGFuc3dlcnMgPSB7fTtcblx0Zm9yIChjb25zdCBpbnB1dCBvZiBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiaW5wdXRbdHlwZT0ncmFkaW8nXTpjaGVja2VkXCIpKSBhbnN3ZXJzW2lucHV0Lm5hbWVdID0gaW5wdXQudmFsdWU7XG5cdGZvciAoY29uc3QgW3RhZywgc2VsZWN0b3JdIG9mIFtcblx0XHRbXCJzZWxlY3RcIiwgXCJzZWxlY3RcIl0sXG5cdFx0W1widGV4dFwiLCBcImlucHV0W3R5cGU9J3RleHQnXVwiXSxcblx0XSkge1xuXHRcdGZvciAoY29uc3QgW2luZGV4LCBjb250cm9sXSBvZiBbLi4ucXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChzZWxlY3RvcildLmVudHJpZXMoKSkge1xuXHRcdFx0aWYgKGNvbnRyb2wudmFsdWUudHJpbSgpICE9PSBcIlwiKSBhbnN3ZXJzW2Ake3RhZ306JHtjb250cm9sLmRhdGFzZXQuYmxhbmsgPz8gaW5kZXh9YF0gPSBjb250cm9sLnZhbHVlO1xuXHRcdH1cblx0fVxuXHRyZXR1cm4gYW5zd2Vycztcbn1cblxuLyoqIFB1dCBzYXZlZCBhbnN3ZXJzIGJhY2sgaW50byB0aGUgcXVlc3Rpb24ncyBjb250cm9scy4gKi9cbmZ1bmN0aW9uIGFwcGx5KHF1ZXN0aW9uLCBhbnN3ZXJzKSB7XG5cdGZvciAoY29uc3QgW2tleSwgdmFsdWVdIG9mIE9iamVjdC5lbnRyaWVzKGFuc3dlcnMpKSB7XG5cdFx0Y29uc3QgW3RhZywgYmxhbmtdID0ga2V5LnNwbGl0KFwiOlwiKTtcblx0XHRpZiAoYmxhbmsgPT09IHVuZGVmaW5lZCkge1xuXHRcdFx0Y29uc3QgaW5wdXQgPSBbLi4ucXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChcImlucHV0W3R5cGU9J3JhZGlvJ11cIildLmZpbmQoKGl0ZW0pID0+IGl0ZW0ubmFtZSA9PT0ga2V5ICYmIGl0ZW0udmFsdWUgPT09IHZhbHVlKTtcblx0XHRcdGlmIChpbnB1dCkgaW5wdXQuY2hlY2tlZCA9IHRydWU7XG5cdFx0XHRjb250aW51ZTtcblx0XHR9XG5cdFx0Y29uc3Qgc2VsZWN0b3IgPSB0YWcgPT09IFwic2VsZWN0XCIgPyBcInNlbGVjdFwiIDogXCJpbnB1dFt0eXBlPSd0ZXh0J11cIjtcblx0XHRjb25zdCBjb250cm9scyA9IFsuLi5xdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKHNlbGVjdG9yKV07XG5cdFx0Y29uc3QgY29udHJvbCA9IGNvbnRyb2xzLmZpbmQoKGl0ZW0pID0+IGl0ZW0uZGF0YXNldC5ibGFuayA9PT0gYmxhbmspID8/IGNvbnRyb2xzW051bWJlcihibGFuayldO1xuXHRcdGlmIChjb250cm9sKSBjb250cm9sLnZhbHVlID0gdmFsdWU7XG5cdH1cblx0bWFya1VzZWRXb3JkcyhxdWVzdGlvbik7XG59XG5cbi8qKiBTYXZlIGEgcXVlc3Rpb24sIG9yIGRyb3AgaXRzIGtleSB3aGVuIGl0IGlzIGVtcHR5LiAqL1xuZnVuY3Rpb24gc2F2ZShyb290LCBxdWVzdGlvbiwgY2hlY2tlZCA9IGZhbHNlKSB7XG5cdGNvbnN0IGFuc3dlcnMgPSBjb2xsZWN0KHF1ZXN0aW9uKTtcblx0Y29uc3Qga2V5ID0gc3RvcmFnZUtleShyb290LCBxdWVzdGlvbik7XG5cdGlmICghT2JqZWN0LmtleXMoYW5zd2VycykubGVuZ3RoKSByZXR1cm4gc3RvcmFnZVJlbW92ZShrZXkpO1xuXHRzdG9yYWdlU2V0KGtleSwgSlNPTi5zdHJpbmdpZnkoeyB2OiAxLCBoOiBoYXNoT2YocXVlc3Rpb24uZGF0YXNldC5hbnN3ZXJzID8/IFwiXCIpLCB0OiBEYXRlLm5vdygpLCBjaGVja2VkLCBhOiBhbnN3ZXJzIH0pKTtcbn1cblxuLyoqIFJlc3RvcmUgYSB3b3Jrc2hlZXQncyBzYXZlZCBhbnN3ZXJzLiBAcmV0dXJucyB7bnVtYmVyfSB0aGUgbmV3ZXN0IHNhdmUgdGltZSwgb3IgMCAqL1xuZnVuY3Rpb24gcmVzdG9yZShyb290KSB7XG5cdGxldCBuZXdlc3QgPSAwO1xuXHRmb3IgKGNvbnN0IHF1ZXN0aW9uIG9mIHF1ZXN0aW9uc0luKHJvb3QsIFwiI3dvcmtzaGVldFwiKSkge1xuXHRcdGlmICghaXNHcmFkYWJsZShxdWVzdGlvbikpIGNvbnRpbnVlO1xuXHRcdGNvbnN0IGtleSA9IHN0b3JhZ2VLZXkocm9vdCwgcXVlc3Rpb24pO1xuXHRcdGNvbnN0IHJhdyA9IHN0b3JhZ2VHZXQoa2V5KTtcblx0XHRpZiAocmF3ID09PSBudWxsKSBjb250aW51ZTtcblx0XHRsZXQgc2F2ZWQ7XG5cdFx0dHJ5IHtcblx0XHRcdHNhdmVkID0gSlNPTi5wYXJzZShyYXcpO1xuXHRcdH0gY2F0Y2gge1xuXHRcdFx0c2F2ZWQgPSBudWxsO1xuXHRcdH1cblx0XHRpZiAoc2F2ZWQ/LnYgIT09IDEgfHwgc2F2ZWQuaCAhPT0gaGFzaE9mKHF1ZXN0aW9uLmRhdGFzZXQuYW5zd2VycyA/PyBcIlwiKSB8fCB0eXBlb2Ygc2F2ZWQuYSAhPT0gXCJvYmplY3RcIikge1xuXHRcdFx0c3RvcmFnZVJlbW92ZShrZXkpO1xuXHRcdFx0Y29udGludWU7XG5cdFx0fVxuXHRcdGFwcGx5KHF1ZXN0aW9uLCBzYXZlZC5hKTtcblx0XHRuZXdlc3QgPSBNYXRoLm1heChuZXdlc3QsIHNhdmVkLnQgPz8gMCk7XG5cdFx0aWYgKHNhdmVkLmNoZWNrZWQpIGNoZWNrKHF1ZXN0aW9uKTtcblx0XHRlbHNlIHNldFN0YXRlKHF1ZXN0aW9uLCBoYXNWYWx1ZShxdWVzdGlvbikgPyBcImFuc3dlcmVkXCIgOiBcInVuYXR0ZW1wdGVkXCIpO1xuXHR9XG5cdHJldHVybiBuZXdlc3Q7XG59XG5cbi8qKiBPbGQtc2hhcGUga2V5cyBhcmUgaWdub3JlZCBhbmQgcHJ1bmVkLiAqL1xuZnVuY3Rpb24gcHJ1bmUoKSB7XG5cdHRyeSB7XG5cdFx0Zm9yIChjb25zdCBrZXkgb2YgT2JqZWN0LmtleXMobG9jYWxTdG9yYWdlKSkge1xuXHRcdFx0aWYgKGtleS5zdGFydHNXaXRoKFwiY2std3M6XCIpICYmICFrZXkuc3RhcnRzV2l0aChQUkVGSVgpKSBsb2NhbFN0b3JhZ2UucmVtb3ZlSXRlbShrZXkpO1xuXHRcdH1cblx0fSBjYXRjaCB7XG5cdFx0Ly8gTm8gc3RvcmFnZSwgbm90aGluZyB0byBwcnVuZS5cblx0fVxufVxuXG4vKiAtLS0tIFNjb3JlcyBhbmQgc3VtbWFyeSAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLSAqL1xuXG5jb25zdCB0YWxseUZvciA9IChyb290LCBzY29wZSkgPT4gcm9vdC5xdWVyeVNlbGVjdG9yKGBbZGF0YS10YWxseT1cIiR7c2NvcGV9XCJdYCk7XG5cbi8qKiBAcGFyYW0ge0hUTUxFbGVtZW50W119IHF1ZXN0aW9ucyAqL1xuZnVuY3Rpb24gY291bnRzKHF1ZXN0aW9ucykge1xuXHRjb25zdCBmb3VuZCA9IHsgcmlnaHQ6IDAsIHdyb25nOiAwLCBwYXJ0aWFsOiAwLCB1bmF0dGVtcHRlZDogMCwgc2VsZjogMCwgdG90YWw6IDAgfTtcblx0Zm9yIChjb25zdCBxdWVzdGlvbiBvZiBxdWVzdGlvbnMpIHtcblx0XHRpZiAoIWlzR3JhZGFibGUocXVlc3Rpb24pKSB7XG5cdFx0XHRmb3VuZC5zZWxmICs9IDE7XG5cdFx0XHRjb250aW51ZTtcblx0XHR9XG5cdFx0Zm91bmQudG90YWwgKz0gMTtcblx0XHRjb25zdCBzdGF0ZSA9IHF1ZXN0aW9uLmRhdGFzZXQuc3RhdGU7XG5cdFx0aWYgKHN0YXRlIGluIGZvdW5kKSBmb3VuZFtzdGF0ZV0gKz0gMTtcblx0XHRlbHNlIGZvdW5kLnVuYXR0ZW1wdGVkICs9IDE7XG5cdH1cblx0cmV0dXJuIGZvdW5kO1xufVxuXG4vKiogYDIgb2YgMjMgY29ycmVjdCBcdTAwQjcgMSB0byB0cnkgYWdhaW4gXHUwMEI3IDIwIHVuYXR0ZW1wdGVkYCAqL1xuZnVuY3Rpb24gdGFsbHlUZXh0KGZvdW5kKSB7XG5cdGNvbnN0IHBhcnRzID0gW3QoXCJ3b3Jrc2hlZXRcIiwgXCJ0YWxseUNvcnJlY3RcIiwgeyByaWdodDogZm91bmQucmlnaHQsIHRvdGFsOiBmb3VuZC50b3RhbCB9KV07XG5cdGlmIChmb3VuZC53cm9uZykgcGFydHMucHVzaCh0KFwid29ya3NoZWV0XCIsIFwidGFsbHlXcm9uZ1wiLCB7IGNvdW50OiBmb3VuZC53cm9uZyB9KSk7XG5cdGlmIChmb3VuZC5wYXJ0aWFsKSBwYXJ0cy5wdXNoKHQoXCJ3b3Jrc2hlZXRcIiwgXCJ0YWxseVBhcnRpYWxcIiwgeyBjb3VudDogZm91bmQucGFydGlhbCB9KSk7XG5cdGlmIChmb3VuZC51bmF0dGVtcHRlZCkgcGFydHMucHVzaCh0KFwid29ya3NoZWV0XCIsIFwidGFsbHlVbmF0dGVtcHRlZFwiLCB7IGNvdW50OiBmb3VuZC51bmF0dGVtcHRlZCB9KSk7XG5cdGlmIChmb3VuZC5zZWxmKSBwYXJ0cy5wdXNoKHQoXCJ3b3Jrc2hlZXRcIiwgXCJ0YWxseVNlbGZcIiwgeyBjb3VudDogZm91bmQuc2VsZiB9KSk7XG5cdHJldHVybiBwYXJ0cy5qb2luKHQoXCJjb21tb25cIiwgXCJzZXBcIikpO1xufVxuXG4vKiogUmVwbGFjZSB0aGUgcGFuZWwncyBcIkJ5IHRvcGljXCIgbGlzdDogZWFjaCBzZWN0aW9uJ3MgY29ycmVjdCBjb3VudCwgbGlua2VkIHRvIHRoZSBzZWN0aW9uLiAqL1xuZnVuY3Rpb24gdG9waWNTdW1tYXJ5KHJvb3QsIHBhbmVsLCBiZWZvcmUpIHtcblx0cGFuZWwucXVlcnlTZWxlY3RvcihcIltkYXRhLXRvcGljLXN1bW1hcnldXCIpPy5yZW1vdmUoKTtcblx0Y29uc3Qgcm93cyA9IFsuLi5yb290LnF1ZXJ5U2VsZWN0b3JBbGwoXCIucHJhY3RpY2Utc2VjdGlvblwiKV0ubWFwKChzZWN0aW9uKSA9PiB7XG5cdFx0Y29uc3QgZ3JhZGVkID0gWy4uLnNlY3Rpb24ucXVlcnlTZWxlY3RvckFsbChcIi5xdWVzdGlvblwiKV0uZmlsdGVyKGlzR3JhZGFibGUpO1xuXHRcdGNvbnN0IHJvdyA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJwXCIpO1xuXHRcdGNvbnN0IGxpbmsgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KFwiYVwiKTtcblx0XHRsaW5rLmhyZWYgPSBgIyR7c2VjdGlvbi5pZH1gO1xuXHRcdGxpbmsudGV4dENvbnRlbnQgPSBzZWN0aW9uLnF1ZXJ5U2VsZWN0b3IoXCJoMiBzcGFuOmxhc3QtY2hpbGRcIik/LnRleHRDb250ZW50ID8/IHNlY3Rpb24uaWQ7XG5cdFx0Y29uc3QgcmlnaHQgPSBncmFkZWQuZmlsdGVyKChxdWVzdGlvbikgPT4gcXVlc3Rpb24uZGF0YXNldC5zdGF0ZSA9PT0gXCJyaWdodFwiKS5sZW5ndGg7XG5cdFx0cm93LmFwcGVuZChsaW5rLCBcIiBcIiwgdChcIndvcmtzaGVldFwiLCBcInRvcGljU2NvcmVcIiwgeyByaWdodCwgdG90YWw6IGdyYWRlZC5sZW5ndGggfSkpO1xuXHRcdHJldHVybiByb3c7XG5cdH0pO1xuXHRpZiAocm93cy5sZW5ndGggPCAyKSByZXR1cm47XG5cdGNvbnN0IHdyYXAgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KFwiZGl2XCIpO1xuXHR3cmFwLmRhdGFzZXQudG9waWNTdW1tYXJ5ID0gXCJcIjtcblx0d3JhcC5jbGFzc05hbWUgPSBcInRvcGljLXN1bW1hcnlcIjtcblx0Y29uc3QgaGVhZGluZyA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJoM1wiKTtcblx0aGVhZGluZy50ZXh0Q29udGVudCA9IHQoXCJ3b3Jrc2hlZXRcIiwgXCJyZXN1bHRzQnlUb3BpY1wiKTtcblx0d3JhcC5hcHBlbmQoaGVhZGluZywgLi4ucm93cyk7XG5cdGJlZm9yZS5iZWZvcmUod3JhcCk7XG59XG5cbi8qKiBGaWxsIGFuZCBzaG93IHRoZSByZXN1bHRzIHBhbmVsIHdpdGggZXZlcnkgcXVlc3Rpb24uICovXG5mdW5jdGlvbiBzdW1tYXJpemUocm9vdCwgZm91bmQsIHF1ZXN0aW9ucykge1xuXHRjb25zdCBwYW5lbCA9IHJvb3QucXVlcnlTZWxlY3RvcihcIltkYXRhLXN1bW1hcnldXCIpO1xuXHRpZiAoIXBhbmVsKSByZXR1cm47XG5cdHBhbmVsLnF1ZXJ5U2VsZWN0b3IoXCJbZGF0YS1zY29yZV1cIikudGV4dENvbnRlbnQgPSBTdHJpbmcoZm91bmQucmlnaHQpO1xuXHRwYW5lbC5xdWVyeVNlbGVjdG9yKFwiW2RhdGEtc2NvcmUtb2ZdXCIpLnRleHRDb250ZW50ID0gdChcIndvcmtzaGVldFwiLCBcInNjb3JlT2ZcIiwgeyB0b3RhbDogZm91bmQudG90YWwgfSk7XG5cdGNvbnN0IGxpc3QgPSBwYW5lbC5xdWVyeVNlbGVjdG9yKFwiW2RhdGEtc3VtbWFyeS1saXN0XVwiKTtcblx0bGlzdC5yZXBsYWNlQ2hpbGRyZW4oKTtcblx0dG9waWNTdW1tYXJ5KHJvb3QsIHBhbmVsLCBsaXN0KTtcblx0Zm9yIChjb25zdCBxdWVzdGlvbiBvZiBxdWVzdGlvbnMpIHtcblx0XHRjb25zdCBzdGF0dXMgPSBpc0dyYWRhYmxlKHF1ZXN0aW9uKSA/IChxdWVzdGlvbi5kYXRhc2V0LnN0YXRlID8/IFwidW5hdHRlbXB0ZWRcIikgOiBcInNlbGZcIjtcblx0XHRjb25zdCBpdGVtID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudChcImxpXCIpO1xuXHRcdGl0ZW0uZGF0YXNldC5zdGF0dXMgPSBzdGF0dXM7XG5cdFx0aWYgKFNUQVRVU19UT05FW3N0YXR1c10pIGl0ZW0uc3R5bGUuc2V0UHJvcGVydHkoXCItLXRvbmVcIiwgU1RBVFVTX1RPTkVbc3RhdHVzXSk7XG5cdFx0Y29uc3QgY2hpcCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJzcGFuXCIpO1xuXHRcdGNoaXAuY2xhc3NOYW1lID0gXCJjaGlwXCI7XG5cdFx0Y29uc3QgbGluayA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJhXCIpO1xuXHRcdGxpbmsuaHJlZiA9IGAjcS0ke3F1ZXN0aW9uLmRhdGFzZXQucXVlc3Rpb259YDtcblx0XHRsaW5rLnRleHRDb250ZW50ID0gcXVlc3Rpb24uZGF0YXNldC5xdWVzdGlvbjtcblx0XHRjb25zdCBsYWJlbCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJzcGFuXCIpO1xuXHRcdGxhYmVsLnRleHRDb250ZW50ID0gdChcIndvcmtzaGVldFwiLCBTVEFUVVNfS0VZW3N0YXR1c10pO1xuXHRcdGNoaXAuYXBwZW5kKGxpbmssIFwiIFwiLCBsYWJlbCk7XG5cdFx0aXRlbS5hcHBlbmQoY2hpcCk7XG5cdFx0bGlzdC5hcHBlbmQoaXRlbSk7XG5cdH1cblx0cGFuZWwucXVlcnlTZWxlY3RvcihcIltkYXRhLXJldHJ5XVwiKS5oaWRkZW4gPSAhKGZvdW5kLndyb25nIHx8IGZvdW5kLnBhcnRpYWwgfHwgZm91bmQudW5hdHRlbXB0ZWQpO1xuXHRwYW5lbC5oaWRkZW4gPSBmYWxzZTtcblx0Y29uc3QgaGVhZGluZyA9IHBhbmVsLnF1ZXJ5U2VsZWN0b3IoXCJoMlwiKTtcblx0aGVhZGluZy50YWJJbmRleCA9IC0xO1xuXHRoZWFkaW5nLmZvY3VzKCk7XG59XG5cbmNvbnN0IGhpZGVTdW1tYXJ5ID0gKHJvb3QpID0+IHtcblx0Y29uc3QgcGFuZWwgPSByb290LnF1ZXJ5U2VsZWN0b3IoXCJbZGF0YS1zdW1tYXJ5XVwiKTtcblx0aWYgKHBhbmVsKSBwYW5lbC5oaWRkZW4gPSB0cnVlO1xufTtcblxuY29uc3QgcHJlZmVyc1JlZHVjZWRNb3Rpb24gPSAoKSA9PiB3aW5kb3cubWF0Y2hNZWRpYShcIihwcmVmZXJzLXJlZHVjZWQtbW90aW9uOiByZWR1Y2UpXCIpLm1hdGNoZXM7XG5cbmRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoXCJjbGlja1wiLCAoZXZlbnQpID0+IHtcblx0Y29uc3QgY2hlY2tCdXR0b24gPSBldmVudC50YXJnZXQuY2xvc2VzdChcIltkYXRhLWNoZWNrXVwiKTtcblx0aWYgKGNoZWNrQnV0dG9uKSB7XG5cdFx0Y29uc3Qgcm9vdCA9IHJvb3RPZihjaGVja0J1dHRvbik7XG5cdFx0Y29uc3Qgc2NvcGUgPSBjaGVja0J1dHRvbi5kYXRhc2V0LmNoZWNrO1xuXHRcdGNvbnN0IHJlc3VsdHNQYW5lbCA9IHJvb3QucXVlcnlTZWxlY3RvcihcIltkYXRhLXN1bW1hcnldXCIpO1xuXHRcdGlmIChzY29wZSA9PT0gXCIjd29ya3NoZWV0XCIgJiYgcmVzdWx0c1BhbmVsICYmICFyZXN1bHRzUGFuZWwuaGlkZGVuKSB7XG5cdFx0XHRyZXN1bHRzUGFuZWwuaGlkZGVuID0gdHJ1ZTtcblx0XHRcdHJldHVybjtcblx0XHR9XG5cdFx0Y29uc3QgcXVlc3Rpb25zID0gcXVlc3Rpb25zSW4ocm9vdCwgc2NvcGUpO1xuXHRcdGZvciAoY29uc3QgcXVlc3Rpb24gb2YgcXVlc3Rpb25zKSB7XG5cdFx0XHRjaGVjayhxdWVzdGlvbik7XG5cdFx0XHRpZiAoaXNHcmFkYWJsZShxdWVzdGlvbikpIHNhdmUocm9vdCwgcXVlc3Rpb24sIHRydWUpO1xuXHRcdH1cblx0XHRjb25zdCBmb3VuZCA9IGNvdW50cyhxdWVzdGlvbnMpO1xuXHRcdGNvbnN0IHRhbGx5ID0gdGFsbHlGb3Iocm9vdCwgc2NvcGUpO1xuXHRcdGlmICh0YWxseSkgdGFsbHkudGV4dENvbnRlbnQgPSB0YWxseVRleHQoZm91bmQpO1xuXHRcdGlmIChzY29wZSA9PT0gXCIjd29ya3NoZWV0XCIpIHN1bW1hcml6ZShyb290LCBmb3VuZCwgcXVlc3Rpb25zKTtcblx0XHRzeW5jTmF2KHJvb3QpO1xuXHRcdHJldHVybjtcblx0fVxuXG5cdGNvbnN0IG9uZUJ1dHRvbiA9IGV2ZW50LnRhcmdldC5jbG9zZXN0KFwiW2RhdGEtY2hlY2stb25lXVwiKTtcblx0aWYgKG9uZUJ1dHRvbikge1xuXHRcdGNvbnN0IHJvb3QgPSByb290T2Yob25lQnV0dG9uKTtcblx0XHRjb25zdCBxdWVzdGlvbiA9IG9uZUJ1dHRvbi5jbG9zZXN0KFwiLnF1ZXN0aW9uXCIpO1xuXHRcdGNoZWNrKHF1ZXN0aW9uKTtcblx0XHRpZiAoaXNHcmFkYWJsZShxdWVzdGlvbikpIHNhdmUocm9vdCwgcXVlc3Rpb24sIHRydWUpO1xuXHRcdHN5bmNOYXYocm9vdCk7XG5cdFx0cmV0dXJuO1xuXHR9XG5cblx0Y29uc3QgcmV0cnlCdXR0b24gPSBldmVudC50YXJnZXQuY2xvc2VzdChcIltkYXRhLXJldHJ5XVwiKTtcblx0aWYgKHJldHJ5QnV0dG9uKSB7XG5cdFx0Y29uc3Qgcm9vdCA9IHJvb3RPZihyZXRyeUJ1dHRvbik7XG5cdFx0Y29uc3QgcXVlc3Rpb25zID0gcXVlc3Rpb25zSW4ocm9vdCwgcmV0cnlCdXR0b24uZGF0YXNldC5yZXRyeSk7XG5cdFx0Y29uc3QgZm91bmQgPSBjb3VudHMocXVlc3Rpb25zKTtcblx0XHRmb3IgKGNvbnN0IHF1ZXN0aW9uIG9mIHF1ZXN0aW9ucykge1xuXHRcdFx0aWYgKHF1ZXN0aW9uLmRhdGFzZXQuc3RhdGUgIT09IFwid3JvbmdcIiAmJiBxdWVzdGlvbi5kYXRhc2V0LnN0YXRlICE9PSBcInBhcnRpYWxcIikgY29udGludWU7XG5cdFx0XHRyZXNldChxdWVzdGlvbik7XG5cdFx0XHRzdG9yYWdlUmVtb3ZlKHN0b3JhZ2VLZXkocm9vdCwgcXVlc3Rpb24pKTtcblx0XHR9XG5cdFx0aGlkZVN1bW1hcnkocm9vdCk7XG5cdFx0Y29uc3QgdGFsbHkgPSB0YWxseUZvcihyb290LCByZXRyeUJ1dHRvbi5kYXRhc2V0LnJldHJ5KTtcblx0XHRpZiAodGFsbHkpIHRhbGx5LnRleHRDb250ZW50ID0gdChcIndvcmtzaGVldFwiLCBcInJldHJ5Q291bnRcIiwgeyBjb3VudDogZm91bmQud3JvbmcgKyBmb3VuZC5wYXJ0aWFsICsgZm91bmQudW5hdHRlbXB0ZWQgfSk7XG5cdFx0c3luY05hdihyb290KTtcblx0XHRjb25zdCBmaXJzdCA9IHF1ZXN0aW9ucy5maW5kKChxdWVzdGlvbikgPT4gaXNHcmFkYWJsZShxdWVzdGlvbikgJiYgcXVlc3Rpb24uZGF0YXNldC5zdGF0ZSAhPT0gXCJyaWdodFwiKTtcblx0XHRjb25zdCBjb250cm9sID0gZmlyc3Q/LnF1ZXJ5U2VsZWN0b3IoXCJpbnB1dCwgc2VsZWN0LCB0ZXh0YXJlYVwiKTtcblx0XHRpZiAoY29udHJvbCkge1xuXHRcdFx0Y29udHJvbC5mb2N1cygpO1xuXHRcdFx0Y29udHJvbC5zY3JvbGxJbnRvVmlldyh7IGJsb2NrOiBcImNlbnRlclwiLCBiZWhhdmlvcjogcHJlZmVyc1JlZHVjZWRNb3Rpb24oKSA/IFwiYXV0b1wiIDogXCJzbW9vdGhcIiB9KTtcblx0XHR9XG5cdFx0cmV0dXJuO1xuXHR9XG5cblx0Y29uc3QgcmVzZXRCdXR0b24gPSBldmVudC50YXJnZXQuY2xvc2VzdChcIltkYXRhLXJlc2V0XVwiKTtcblx0aWYgKHJlc2V0QnV0dG9uKSB7XG5cdFx0aWYgKCF3aW5kb3cuY29uZmlybShyZXNldEJ1dHRvbi5kYXRhc2V0LmNvbmZpcm0pKSByZXR1cm47XG5cdFx0Y29uc3Qgcm9vdCA9IHJvb3RPZihyZXNldEJ1dHRvbik7XG5cdFx0Y29uc3Qgc2NvcGUgPSByZXNldEJ1dHRvbi5kYXRhc2V0LnJlc2V0O1xuXHRcdGZvciAoY29uc3QgcXVlc3Rpb24gb2YgcXVlc3Rpb25zSW4ocm9vdCwgc2NvcGUpKSB7XG5cdFx0XHRyZXNldChxdWVzdGlvbik7XG5cdFx0XHRzdG9yYWdlUmVtb3ZlKHN0b3JhZ2VLZXkocm9vdCwgcXVlc3Rpb24pKTtcblx0XHR9XG5cdFx0Y29uc3QgdGFsbHkgPSB0YWxseUZvcihyb290LCBzY29wZSk7XG5cdFx0aWYgKHRhbGx5KSB0YWxseS50ZXh0Q29udGVudCA9IFwiXCI7XG5cdFx0aGlkZVN1bW1hcnkocm9vdCk7XG5cdFx0aWYgKHNjb3BlID09PSBcIiN3b3Jrc2hlZXRcIikge1xuXHRcdFx0Y29uc3Qgbm90ZSA9IHJvb3QucXVlcnlTZWxlY3RvcihcIltkYXRhLXJlc3RvcmUtbm90ZV1cIik7XG5cdFx0XHRpZiAobm90ZSkgbm90ZS5oaWRkZW4gPSB0cnVlO1xuXHRcdH1cblx0XHRzeW5jTmF2KHJvb3QpO1xuXHR9XG59KTtcblxuLyogRWRpdGluZyBhbiBhbnN3ZXI6IHRoZSBvbGQgdmVyZGljdCBubyBsb25nZXIgYXBwbGllcy4gTm90aGluZyBpcyByZWdyYWRlZC4gKi9cbmNvbnN0IG9uRWRpdCA9IChldmVudCkgPT4ge1xuXHRjb25zdCBxdWVzdGlvbiA9IGV2ZW50LnRhcmdldC5jbG9zZXN0Py4oXCIucXVlc3Rpb25cIik7XG5cdGlmICghcXVlc3Rpb24gfHwgIWlzR3JhZGFibGUocXVlc3Rpb24pKSByZXR1cm47XG5cdGNvbnN0IHJvb3QgPSByb290T2YocXVlc3Rpb24pO1xuXHRpZiAoIXJvb3QpIHJldHVybjtcblx0Y2xlYXJGZWVkYmFjayhxdWVzdGlvbik7XG5cdHNldFN0YXRlKHF1ZXN0aW9uLCBoYXNWYWx1ZShxdWVzdGlvbikgPyBcImFuc3dlcmVkXCIgOiBcInVuYXR0ZW1wdGVkXCIpO1xuXHRzYXZlKHJvb3QsIHF1ZXN0aW9uLCBmYWxzZSk7XG5cdHN5bmNOYXYocm9vdCk7XG59O1xuZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcihcImlucHV0XCIsIG9uRWRpdCk7XG5kb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKFwiY2hhbmdlXCIsIG9uRWRpdCk7XG5cbi8qIENpdGF0aW9uIHBhbmVscyBhcmUgYW4gZXhjbHVzaXZlIGdyb3VwIHRocm91Z2ggYDxkZXRhaWxzIG5hbWU+YDsgRXNjYXBlXG4gICBjbG9zZXMgd2hpY2hldmVyIGlzIG9wZW4uICovXG5kb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKFwia2V5ZG93blwiLCAoZXZlbnQpID0+IHtcblx0aWYgKGV2ZW50LmtleSAhPT0gXCJFc2NhcGVcIikgcmV0dXJuO1xuXHRmb3IgKGNvbnN0IG9wZW4gb2YgZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbChcIi5jaXRlW29wZW5dXCIpKSBvcGVuLm9wZW4gPSBmYWxzZTtcbn0pO1xuXG4vKlxuICogRHJhZyBhbmQgZHJvcCwgZm9yIHRoZSBxdWVzdGlvbnMgd2hvc2UgZGF0YSBhc2tzIGZvciBpdC5cbiAqXG4gKiBBIHBvaW50ZXIgYWZmb3JkYW5jZSBsYXllcmVkIG92ZXIgdGhlIHJlYWwgY29udHJvbCwgbmV2ZXIgYSByZXBsYWNlbWVudCBmb3JcbiAqIGl0OiB0aGUgPHNlbGVjdD4gb3IgdGV4dCBpbnB1dCBzdGF5cyB0aGUga2V5Ym9hcmQsIHRvdWNoIGFuZCBzY3JlZW4tcmVhZGVyXG4gKiBwYXRoIChIVE1MNSBkcmFnIGV2ZW50cyBkbyBub3QgZmlyZSBmcm9tIHRvdWNoKSwgYW5kIGEgZHJvcCBqdXN0IHNldHMgaXRzXG4gKiB2YWx1ZS4gTm90aGluZyBoZXJlIGlzIG5lZWRlZCB0byBhbnN3ZXIgYSBxdWVzdGlvbi5cbiAqL1xuY29uc3QgRFJPUFBFRF9NUyA9IDcwMDtcblxuLyoqIE1hcmsgdGhlIGJhbmsgd29yZHMgdGhhdCBhbHJlYWR5IGFwcGVhciBpbiB0aGlzIHF1ZXN0aW9uJ3MgYmxhbmtzLiAqL1xuZnVuY3Rpb24gbWFya1VzZWRXb3JkcyhxdWVzdGlvbikge1xuXHRjb25zdCBiYW5rID0gcXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChcIi53b3JkLWJhbmsgLndvcmRbZGF0YS13b3JkXVwiKTtcblx0aWYgKCFiYW5rLmxlbmd0aCkgcmV0dXJuO1xuXHRjb25zdCB0eXBlZCA9IFsuLi5xdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiLmJsYW5rcyBpbnB1dFt0eXBlPSd0ZXh0J11cIildXG5cdFx0LmZsYXRNYXAoKGlucHV0KSA9PiBub3JtYWxpemUoaW5wdXQudmFsdWUpLnNwbGl0KFwiIFwiKSlcblx0XHQuZmlsdGVyKEJvb2xlYW4pO1xuXHRmb3IgKGNvbnN0IHdvcmQgb2YgYmFuaykge1xuXHRcdGlmICh0eXBlZC5pbmNsdWRlcyhub3JtYWxpemUod29yZC5kYXRhc2V0LndvcmQpKSkgd29yZC5kYXRhc2V0LnVzZWQgPSBcIlwiO1xuXHRcdGVsc2UgZGVsZXRlIHdvcmQuZGF0YXNldC51c2VkO1xuXHR9XG59XG5cbi8qIFRoZSBiYW5rIGVudHJpZXMgYW5kIHJvd3Mgb2Ygb25lIHF1ZXN0aW9uIHRoYXQgdGFrZSBkcm9wczogYSBtYXRjaCBhbmQgYSBmaWxsIHNoYXJlIHRoaXMuICovXG5mdW5jdGlvbiBkcmFnRHJvcChxdWVzdGlvbikge1xuXHRmb3IgKGNvbnN0IGNoaXAgb2YgcXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbCgnW2RyYWdnYWJsZT1cInRydWVcIl1bZGF0YS1sZXR0ZXJdLCBbZHJhZ2dhYmxlPVwidHJ1ZVwiXVtkYXRhLXdvcmRdJykpIHtcblx0XHRjb25zdCBwYXlsb2FkID0gY2hpcC5kYXRhc2V0LmxldHRlciA/PyBjaGlwLmRhdGFzZXQud29yZDtcblx0XHRjaGlwLmFkZEV2ZW50TGlzdGVuZXIoXCJkcmFnc3RhcnRcIiwgKGV2ZW50KSA9PiB7XG5cdFx0XHRldmVudC5kYXRhVHJhbnNmZXIuc2V0RGF0YShcInRleHQvcGxhaW5cIiwgcGF5bG9hZCk7XG5cdFx0XHRldmVudC5kYXRhVHJhbnNmZXIuZWZmZWN0QWxsb3dlZCA9IFwiY29weVwiO1xuXHRcdFx0Y2hpcC5kYXRhc2V0LmRyYWdnaW5nID0gXCJcIjtcblx0XHR9KTtcblx0XHRjaGlwLmFkZEV2ZW50TGlzdGVuZXIoXCJkcmFnZW5kXCIsICgpID0+IGRlbGV0ZSBjaGlwLmRhdGFzZXQuZHJhZ2dpbmcpO1xuXHR9XG5cdGZvciAoY29uc3Qgcm93IG9mIHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCJbZGF0YS1kcm9wXVwiKSkge1xuXHRcdC8vIFRoZSBkcm9wIG9ubHkgbGFuZHMgaWYgZHJhZ292ZXIgY2FuY2VscyB0aGUgZGVmYXVsdC5cblx0XHRyb3cuYWRkRXZlbnRMaXN0ZW5lcihcImRyYWdvdmVyXCIsIChldmVudCkgPT4ge1xuXHRcdFx0ZXZlbnQucHJldmVudERlZmF1bHQoKTtcblx0XHRcdGV2ZW50LmRhdGFUcmFuc2Zlci5kcm9wRWZmZWN0ID0gXCJjb3B5XCI7XG5cdFx0XHRyb3cuZGF0YXNldC5vdmVyID0gXCJcIjtcblx0XHR9KTtcblx0XHRyb3cuYWRkRXZlbnRMaXN0ZW5lcihcImRyYWdsZWF2ZVwiLCAoZXZlbnQpID0+IHtcblx0XHRcdGlmICghcm93LmNvbnRhaW5zKGV2ZW50LnJlbGF0ZWRUYXJnZXQpKSBkZWxldGUgcm93LmRhdGFzZXQub3Zlcjtcblx0XHR9KTtcblx0XHRyb3cuYWRkRXZlbnRMaXN0ZW5lcihcImRyb3BcIiwgKGV2ZW50KSA9PiB7XG5cdFx0XHRldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xuXHRcdFx0ZGVsZXRlIHJvdy5kYXRhc2V0Lm92ZXI7XG5cdFx0XHRjb25zdCBkcm9wcGVkID0gZXZlbnQuZGF0YVRyYW5zZmVyLmdldERhdGEoXCJ0ZXh0L3BsYWluXCIpO1xuXHRcdFx0aWYgKCFkcm9wcGVkIHx8ICFhcHBseURyb3Aocm93LCBkcm9wcGVkKSkgcmV0dXJuO1xuXHRcdFx0cm93LmRhdGFzZXQuZHJvcHBlZCA9IFwiXCI7XG5cdFx0XHRzZXRUaW1lb3V0KCgpID0+IGRlbGV0ZSByb3cuZGF0YXNldC5kcm9wcGVkLCBEUk9QUEVEX01TKTtcblx0XHRcdG1hcmtVc2VkV29yZHMocm93LmNsb3Nlc3QoXCIucXVlc3Rpb25cIikpO1xuXHRcdH0pO1xuXHR9XG59XG5cbi8qKlxuICogQXBwbHkgYSBkcm9wcGVkIHZhbHVlIHRvIHRoZSByb3cncyBjb250cm9sLlxuICogQSBzZWxlY3QgdGFrZXMgdGhlIGxldHRlciBvdXRyaWdodDsgYSB0ZXh0IGJsYW5rIGFwcGVuZHMsIGJlY2F1c2Ugb25lIG9mXG4gKiB0aGVtIGhvbGRzIHRocmVlIHdvcmRzLlxuICogQHJldHVybnMge2Jvb2xlYW59IHdoZXRoZXIgYW55dGhpbmcgd2FzIHNldFxuICovXG5mdW5jdGlvbiBhcHBseURyb3Aocm93LCBkcm9wcGVkKSB7XG5cdGNvbnN0IHNlbGVjdCA9IHJvdy5xdWVyeVNlbGVjdG9yKFwic2VsZWN0XCIpO1xuXHRpZiAoc2VsZWN0KSB7XG5cdFx0aWYgKCFbLi4uc2VsZWN0Lm9wdGlvbnNdLnNvbWUoKG9wdGlvbikgPT4gb3B0aW9uLnZhbHVlID09PSBkcm9wcGVkKSkgcmV0dXJuIGZhbHNlO1xuXHRcdHNlbGVjdC52YWx1ZSA9IGRyb3BwZWQ7XG5cdFx0c2VsZWN0LmRpc3BhdGNoRXZlbnQobmV3IEV2ZW50KFwiY2hhbmdlXCIsIHsgYnViYmxlczogdHJ1ZSB9KSk7XG5cdFx0cmV0dXJuIHRydWU7XG5cdH1cblxuXHRjb25zdCBpbnB1dCA9IHJvdy5xdWVyeVNlbGVjdG9yKFwiaW5wdXRbdHlwZT0ndGV4dCddXCIpO1xuXHRpZiAoIWlucHV0KSByZXR1cm4gZmFsc2U7XG5cdGNvbnN0IGN1cnJlbnQgPSBpbnB1dC52YWx1ZS50cmltKCk7XG5cdGlmIChub3JtYWxpemUoY3VycmVudCkuc3BsaXQoXCIgXCIpLmluY2x1ZGVzKG5vcm1hbGl6ZShkcm9wcGVkKSkpIHJldHVybiBmYWxzZTtcblx0aW5wdXQudmFsdWUgPSBjdXJyZW50ID8gYCR7Y3VycmVudH0sICR7ZHJvcHBlZH1gIDogZHJvcHBlZDtcblx0aW5wdXQuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJpbnB1dFwiLCB7IGJ1YmJsZXM6IHRydWUgfSkpO1xuXHRyZXR1cm4gdHJ1ZTtcbn1cblxuLyoqXG4gKiBXaGlsZSB0aGUgcmVzdWx0cyBwYW5lbCBzaG93cywgU2VlIHJlc3VsdHMgcmVhZHMgSGlkZSByZXN1bHRzIGFuZCBoaWRlcyBpdC4gVGhlIHBhbmVsIGlzIHdhdGNoZWQgcmF0aGVyIHRoYW4gdGhlIGNsaWNrLCBzbyBDbGVhciBteSBhbnN3ZXJzIGFuZCBUcnkgbWlzc2VkIHF1ZXN0aW9ucyByZXN0b3JlIHRoZSBsYWJlbCB0b28uXG4gKiBAcGFyYW0ge0hUTUxFbGVtZW50fSByb290IGEgYFtkYXRhLXdvcmtzaGVldF1gIGVsZW1lbnRcbiAqL1xuZnVuY3Rpb24gaW5pdFJlc3VsdHNUb2dnbGUocm9vdCkge1xuXHRjb25zdCBidXR0b24gPSByb290LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLWNoZWNrPVwiI3dvcmtzaGVldFwiXScpO1xuXHRjb25zdCBwYW5lbCA9IHJvb3QucXVlcnlTZWxlY3RvcihcIltkYXRhLXN1bW1hcnldXCIpO1xuXHRpZiAoIWJ1dHRvbiB8fCAhcGFuZWwpIHJldHVybjtcblx0Y29uc3Qgc2hvd0xhYmVsID0gYnV0dG9uLnRleHRDb250ZW50O1xuXHRjb25zdCBzeW5jID0gKCkgPT4ge1xuXHRcdGJ1dHRvbi50ZXh0Q29udGVudCA9IHBhbmVsLmhpZGRlbiA/IHNob3dMYWJlbCA6IHQoXCJ3b3Jrc2hlZXRcIiwgXCJoaWRlUmVzdWx0c1wiKTtcblx0XHRidXR0b24uc2V0QXR0cmlidXRlKFwiYXJpYS1leHBhbmRlZFwiLCBTdHJpbmcoIXBhbmVsLmhpZGRlbikpO1xuXHR9O1xuXHRuZXcgTXV0YXRpb25PYnNlcnZlcihzeW5jKS5vYnNlcnZlKHBhbmVsLCB7IGF0dHJpYnV0ZXM6IHRydWUsIGF0dHJpYnV0ZUZpbHRlcjogW1wiaGlkZGVuXCJdIH0pO1xuXHRzeW5jKCk7XG59XG5cbi8qKlxuICogQSB0ZXJtJ3MgZGVmaW5pdGlvbiBhbHNvIG9wZW5zIG9uIGhvdmVyLiBCcm93c2VycyB3aXRoIGludGVyZXN0IGludm9rZXJzIGRvIGl0IG5hdGl2ZWx5ICh0aGUgYnV0dG9uJ3MgYGludGVyZXN0Zm9yYCBhbmQgdGhlIGBpbnRlcmVzdC1kZWxheWAgaW4gcHJhY3RpY2UtdGVybXMud2ViYykuIEVsc2V3aGVyZSB0aGlzIGRvZXMgdGhlIHNhbWUgd2l0aCBhIGJlYXQgYmVmb3JlIG9wZW5pbmcsIHNvIGEgcG9pbnRlciBzd2VlcGluZyBhY3Jvc3MgdGhlIGJhbmsgb3BlbnMgbm90aGluZywgYW5kIGEgZ3JhY2UgYmVmb3JlIGNsb3NpbmcsIHNvIHRoZSBwb2ludGVyIGNhbiByZWFjaCB0aGUgc2xpZGUgbGluay4gT25seSBhIGZpbmUgaG92ZXJpbmcgcG9pbnRlcjsgY2xpY2ssIHRhcCwga2V5Ym9hcmQgYW5kIEVzY2FwZSBrZWVwIHdvcmtpbmcgdGhyb3VnaCB0aGUgcG9wb3ZlciwgYW5kIGEgZGVmaW5pdGlvbiBvcGVuZWQgYnkgY2xpY2sgc3RheXMgdW50aWwgZGlzbWlzc2VkLlxuICovXG5mdW5jdGlvbiBpbml0VGVybXMoKSB7XG5cdGlmIChPYmplY3QuaGFzT3duKEhUTUxCdXR0b25FbGVtZW50LnByb3RvdHlwZSwgXCJpbnRlcmVzdEZvckVsZW1lbnRcIikpIHJldHVybjtcblx0Y29uc3QgT1BFTl9ERUxBWSA9IDQwMDtcblx0Y29uc3QgQ0xPU0VfREVMQVkgPSAyNTA7XG5cdGNvbnN0IGhvdmVyaW5nID0gbWF0Y2hNZWRpYShcIihob3ZlcjogaG92ZXIpIGFuZCAocG9pbnRlcjogZmluZSlcIik7XG5cdGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoXCJbZGF0YS13b3Jrc2hlZXRdIC50ZXJtLWJhbmsgbGlcIikuZm9yRWFjaCgoaXRlbSwgaW5kZXgpID0+IHtcblx0XHRjb25zdCB0ZXJtID0gaXRlbS5xdWVyeVNlbGVjdG9yKFwiYnV0dG9uLnRlcm1cIik7XG5cdFx0Y29uc3QgZGVmaW5pdGlvbiA9IGl0ZW0ucXVlcnlTZWxlY3RvcihcIltwb3BvdmVyXVwiKTtcblx0XHRpZiAoIXRlcm0gfHwgIWRlZmluaXRpb24pIHJldHVybjtcblx0XHQvLyBzaG93UG9wb3ZlcigpIGhhcyBubyBpbnZva2VyIHRvIGFuY2hvciB0bywgc28gdGhlIGFuY2hvciBpcyBuYW1lZC5cblx0XHR0ZXJtLnN0eWxlLmFuY2hvck5hbWUgPSBgLS10ZXJtLSR7aW5kZXh9YDtcblx0XHRkZWZpbml0aW9uLnN0eWxlLnBvc2l0aW9uQW5jaG9yID0gYC0tdGVybS0ke2luZGV4fWA7XG5cdFx0bGV0IG9wZW5pbmc7XG5cdFx0bGV0IGNsb3Npbmc7XG5cdFx0bGV0IHBpbm5lZCA9IGZhbHNlO1xuXHRcdGNvbnN0IGlzT3BlbiA9ICgpID0+IGRlZmluaXRpb24ubWF0Y2hlcyhcIjpwb3BvdmVyLW9wZW5cIik7XG5cdFx0Y29uc3QgYXJtID0gKCkgPT4ge1xuXHRcdFx0Y2xlYXJUaW1lb3V0KGNsb3NpbmcpO1xuXHRcdFx0aWYgKCFob3ZlcmluZy5tYXRjaGVzIHx8IGlzT3BlbigpKSByZXR1cm47XG5cdFx0XHRjbGVhclRpbWVvdXQob3BlbmluZyk7XG5cdFx0XHRvcGVuaW5nID0gc2V0VGltZW91dCgoKSA9PiBkZWZpbml0aW9uLnNob3dQb3BvdmVyKCksIE9QRU5fREVMQVkpO1xuXHRcdH07XG5cdFx0Y29uc3QgbGVhdmUgPSAoKSA9PiB7XG5cdFx0XHRjbGVhclRpbWVvdXQob3BlbmluZyk7XG5cdFx0XHRpZiAocGlubmVkIHx8ICFpc09wZW4oKSkgcmV0dXJuO1xuXHRcdFx0Y2xlYXJUaW1lb3V0KGNsb3NpbmcpO1xuXHRcdFx0Y2xvc2luZyA9IHNldFRpbWVvdXQoKCkgPT4gZGVmaW5pdGlvbi5oaWRlUG9wb3ZlcigpLCBDTE9TRV9ERUxBWSk7XG5cdFx0fTtcblx0XHR0ZXJtLmFkZEV2ZW50TGlzdGVuZXIoXCJwb2ludGVyZW50ZXJcIiwgYXJtKTtcblx0XHR0ZXJtLmFkZEV2ZW50TGlzdGVuZXIoXCJwb2ludGVybGVhdmVcIiwgbGVhdmUpO1xuXHRcdGRlZmluaXRpb24uYWRkRXZlbnRMaXN0ZW5lcihcInBvaW50ZXJlbnRlclwiLCAoKSA9PiBjbGVhclRpbWVvdXQoY2xvc2luZykpO1xuXHRcdGRlZmluaXRpb24uYWRkRXZlbnRMaXN0ZW5lcihcInBvaW50ZXJsZWF2ZVwiLCBsZWF2ZSk7XG5cdFx0Ly8gVGhlIGNsaWNrJ3Mgb3duIHRvZ2dsZSBydW5zIGFmdGVyIHRoaXMgaGFuZGxlcjogYW4gb3BlbiBkZWZpbml0aW9uIGlzIGFib3V0IHRvIGNsb3NlLCBhIGNsb3NlZCBvbmUgdG8gb3Blbi5cblx0XHR0ZXJtLmFkZEV2ZW50TGlzdGVuZXIoXCJjbGlja1wiLCAoKSA9PiB7XG5cdFx0XHRjbGVhclRpbWVvdXQob3BlbmluZyk7XG5cdFx0XHRwaW5uZWQgPSAhaXNPcGVuKCk7XG5cdFx0fSk7XG5cdFx0ZGVmaW5pdGlvbi5hZGRFdmVudExpc3RlbmVyKFwidG9nZ2xlXCIsIChldmVudCkgPT4ge1xuXHRcdFx0aWYgKGV2ZW50Lm5ld1N0YXRlID09PSBcImNsb3NlZFwiKSBwaW5uZWQgPSBmYWxzZTtcblx0XHR9KTtcblx0fSk7XG59XG5cbi8qKlxuICogRG93bmxvYWQgdGhpcyBwYWdlIGFzIG9uZSBzZWxmLWNvbnRhaW5lZCBIVE1MIGZpbGUuIFRoZSBidWlsZCBhbHJlYWR5IGlubGluZXMgdGhlIHN0eWxlcywgZm9udHMgYW5kIHNjcmlwdHMsIHNvIHRoaXMgZHJvcHMgdGhlIHNpdGUgY2hyb21lIGFuZCB0aGUgc2NyaXB0cyB0aGF0IGxvYWQgZnJvbSB0aGUgc2l0ZSwgYW5kIG1ha2VzIHRoZSByZW1haW5pbmcgbGlua3MgYWJzb2x1dGUuXG4gKi9cbmFzeW5jIGZ1bmN0aW9uIGRvd25sb2FkUGFnZSgpIHtcblx0Y29uc3QgZG9jID0gbmV3IERPTVBhcnNlcigpLnBhcnNlRnJvbVN0cmluZyhhd2FpdCAoYXdhaXQgZmV0Y2gobG9jYXRpb24ucGF0aG5hbWUpKS50ZXh0KCksIFwidGV4dC9odG1sXCIpO1xuXHRkb2MucXVlcnlTZWxlY3RvckFsbChcIiN0by1jb250ZW50LCBib2R5ID4gaGVhZGVyLCBib2R5ID4gZm9vdGVyLCBzY3JpcHRbc3JjXVwiKS5mb3JFYWNoKChlbGVtZW50KSA9PiBlbGVtZW50LnJlbW92ZSgpKTtcblx0Zm9yIChjb25zdCBlbGVtZW50IG9mIGRvYy5xdWVyeVNlbGVjdG9yQWxsKFwiW2hyZWZdLCBbc3JjXVwiKSkge1xuXHRcdGZvciAoY29uc3QgbmFtZSBvZiBbXCJocmVmXCIsIFwic3JjXCJdKSB7XG5cdFx0XHRjb25zdCB2YWx1ZSA9IGVsZW1lbnQuZ2V0QXR0cmlidXRlKG5hbWUpO1xuXHRcdFx0aWYgKHZhbHVlICYmICEvXig/OiN8W2Etel1bYS16MC05Ky4tXSo6KS9pLnRlc3QodmFsdWUpKSBlbGVtZW50LnNldEF0dHJpYnV0ZShuYW1lLCBuZXcgVVJMKHZhbHVlLCBsb2NhdGlvbi5ocmVmKS5ocmVmKTtcblx0XHR9XG5cdH1cblx0Y29uc3QgbGluayA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJhXCIpO1xuXHRsaW5rLmhyZWYgPSBVUkwuY3JlYXRlT2JqZWN0VVJMKG5ldyBCbG9iKFtgPCFkb2N0eXBlIGh0bWw+XFxuJHtkb2MuZG9jdW1lbnRFbGVtZW50Lm91dGVySFRNTH1gXSwgeyB0eXBlOiBcInRleHQvaHRtbFwiIH0pKTtcblx0bGluay5kb3dubG9hZCA9IGAke2xvY2F0aW9uLnBhdGhuYW1lLnNwbGl0KFwiL1wiKS5maWx0ZXIoQm9vbGVhbikucG9wKCl9Lmh0bWxgO1xuXHRsaW5rLmNsaWNrKCk7XG5cdFVSTC5yZXZva2VPYmplY3RVUkwobGluay5ocmVmKTtcbn1cblxuLyoqXG4gKiBgP2VtYmVkYCBzaG93cyB0aGUgd29ya3NoZWV0IHdpdGhvdXQgdGhlIHNpdGUgY2hyb21lICh0aGUgc3R5bGVzaGVldCBoaWRlcyBpdCkgYW5kIGFkZHMgYSBidXR0b24gdGhhdCBkb3dubG9hZHMgdGhlIHBhZ2UgYXMgb25lIGZpbGUgZm9yIGFuIExNUy4gVGhlIGZpbGUgaXMgbWFkZSBpbiB0aGUgYnJvd3Nlciwgc28gdGhlcmUgaXMgbm8gYnVpbGQgc3RlcC5cbiAqL1xuZnVuY3Rpb24gaW5pdEVtYmVkKCkge1xuXHRpZiAoIW5ldyBVUkxTZWFyY2hQYXJhbXMobG9jYXRpb24uc2VhcmNoKS5oYXMoXCJlbWJlZFwiKSkgcmV0dXJuO1xuXHRkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuZGF0YXNldC5lbWJlZCA9IFwiXCI7XG5cdGNvbnN0IGJhciA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJwXCIpO1xuXHRiYXIuY2xhc3NOYW1lID0gXCJlbWJlZC1iYXJcIjtcblx0Y29uc3QgYnV0dG9uID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudChcImJ1dHRvblwiKTtcblx0YnV0dG9uLnR5cGUgPSBcImJ1dHRvblwiO1xuXHRjb25zdCBsYWJlbCA9IHQoXCJ3b3Jrc2hlZXRcIiwgXCJlbWJlZERvd25sb2FkXCIpO1xuXHRidXR0b24udGV4dENvbnRlbnQgPSBsYWJlbDtcblx0YnV0dG9uLmFkZEV2ZW50TGlzdGVuZXIoXCJjbGlja1wiLCBhc3luYyAoKSA9PiB7XG5cdFx0YnV0dG9uLmRpc2FibGVkID0gdHJ1ZTtcblx0XHRidXR0b24udGV4dENvbnRlbnQgPSB0KFwid29ya3NoZWV0XCIsIFwiZW1iZWRQcmVwYXJpbmdcIik7XG5cdFx0dHJ5IHtcblx0XHRcdGF3YWl0IGRvd25sb2FkUGFnZSgpO1xuXHRcdFx0YnV0dG9uLnRleHRDb250ZW50ID0gbGFiZWw7XG5cdFx0fSBjYXRjaCB7XG5cdFx0XHRidXR0b24udGV4dENvbnRlbnQgPSB0KFwid29ya3NoZWV0XCIsIFwiZW1iZWRGYWlsZWRcIik7XG5cdFx0XHRzZXRUaW1lb3V0KCgpID0+IChidXR0b24udGV4dENvbnRlbnQgPSBsYWJlbCksIDQwMDApO1xuXHRcdH1cblx0XHRidXR0b24uZGlzYWJsZWQgPSBmYWxzZTtcblx0fSk7XG5cdGJhci5hcHBlbmQoYnV0dG9uLCBgICR7dChcIndvcmtzaGVldFwiLCBcImVtYmVkSGludFwiKX1gKTtcblx0ZG9jdW1lbnQucXVlcnlTZWxlY3RvcihcIiNtYWluLWNvbnRlbnRcIik/LnByZXBlbmQoYmFyKTtcbn1cblxuLyoqIFdoYXQgYSBraW5kJ3Mgc2NyaXB0IGdldHMgdG8gdXNlOiB0aGUgZ3JhZGVyJ3MgdG9vbHMgYW5kIHRoZSBzaGFyZWQgZHJhZyBhbmQgZHJvcC4gKi9cbmNvbnN0IGhlbHBlcnMgPSB7IG1hcmssIGNoZWNrZWRWYWx1ZSwgbm9ybWFsaXplLCBtYXJrVXNlZFdvcmRzLCBkcmFnRHJvcCB9O1xuXG4vKiBPbiBsb2FkLCBvbmNlIGV2ZXJ5IGtpbmQncyBzY3JpcHQgaGFzIHJlZ2lzdGVyZWQ6IGxldCBlYWNoIGtpbmQgZW5oYW5jZSBpdHMgcXVlc3Rpb25zLCByZXN0b3JlIHNhdmVkIGFuc3dlcnMsIHN0YXJ0IHRoZSBxdWVzdGlvbiBsaXN0LiAqL1xuZnVuY3Rpb24gaW5pdCgpIHtcblx0Zm9yIChjb25zdCBxdWVzdGlvbiBvZiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKFwiLnF1ZXN0aW9uXCIpKSBraW5kcygpW3F1ZXN0aW9uLmRhdGFzZXQua2luZF0/LmVuaGFuY2U/LihxdWVzdGlvbiwgaGVscGVycyk7XG5cdHBydW5lKCk7XG5cdGZvciAoY29uc3Qgcm9vdCBvZiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKFwiW2RhdGEtd29ya3NoZWV0XVwiKSkge1xuXHRcdGZvciAoY29uc3QgcXVlc3Rpb24gb2YgcXVlc3Rpb25zSW4ocm9vdCwgXCIjd29ya3NoZWV0XCIpKSB7XG5cdFx0XHRpZiAoIWlzR3JhZGFibGUocXVlc3Rpb24pKSBzZXRTdGF0ZShxdWVzdGlvbiwgXCJzZWxmXCIpO1xuXHRcdFx0ZWxzZSBpZiAoIXF1ZXN0aW9uLmRhdGFzZXQuc3RhdGUpIHNldFN0YXRlKHF1ZXN0aW9uLCBcInVuYXR0ZW1wdGVkXCIpO1xuXHRcdH1cblx0XHRjb25zdCBuZXdlc3QgPSByZXN0b3JlKHJvb3QpO1xuXHRcdGNvbnN0IG5vdGUgPSByb290LnF1ZXJ5U2VsZWN0b3IoXCJbZGF0YS1yZXN0b3JlLW5vdGVdXCIpO1xuXHRcdGlmIChuZXdlc3QgJiYgbm90ZSkge1xuXHRcdFx0Y29uc3Qgd2hlbiA9IG5ldyBJbnRsLkRhdGVUaW1lRm9ybWF0KGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5sYW5nIHx8IFwiZW4tVVNcIiwgeyB3ZWVrZGF5OiBcInNob3J0XCIsIGhvdXI6IFwibnVtZXJpY1wiLCBtaW51dGU6IFwiMi1kaWdpdFwiIH0pLmZvcm1hdChuZXdlc3QpO1xuXHRcdFx0bm90ZS50ZXh0Q29udGVudCA9IHQoXCJ3b3Jrc2hlZXRcIiwgXCJyZXN0b3JlZFwiLCB7IHdoZW4gfSk7XG5cdFx0XHRub3RlLmhpZGRlbiA9IGZhbHNlO1xuXHRcdH1cblx0XHRzeW5jTmF2KHJvb3QpO1xuXHRcdGluaXRSZXN1bHRzVG9nZ2xlKHJvb3QpO1xuXHR9XG5cdGluaXRUZXJtcygpO1xuXHRpbml0RW1iZWQoKTtcbn1cblxuaWYgKGRvY3VtZW50LnJlYWR5U3RhdGUgPT09IFwibG9hZGluZ1wiIHx8IGRvY3VtZW50LnJlYWR5U3RhdGUgPT09IFwiaW50ZXJhY3RpdmVcIikgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcihcIkRPTUNvbnRlbnRMb2FkZWRcIiwgaW5pdCwgeyBvbmNlOiB0cnVlIH0pO1xuZWxzZSBpbml0KCk7XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBWUEsSUFBTSxFQUFFLEVBQUUsSUFBSSxPQUFPO0FBR3JCLElBQU0sWUFBWSxDQUFDLFVBQ2xCLE1BQ0UsWUFBWSxFQUNaLFdBQVcsVUFBVSxFQUFFLEVBQ3ZCLFdBQVcsWUFBWSxHQUFHLEVBQzFCLFdBQVcsUUFBUSxHQUFHLEVBQ3RCLEtBQUs7QUFJUixPQUFPLFdBQVcsRUFBRSxVQUFVO0FBRzlCLElBQU0sU0FBUyxDQUFDLFlBQVksUUFBUSxRQUFRLGtCQUFrQjtBQU05RCxJQUFNLGNBQWMsQ0FBQyxNQUFNLFVBQVU7QUFFcEMsUUFBTSxTQUFTLEtBQUssUUFBUSxLQUFLLElBQUksT0FBTyxLQUFLLGNBQWMsS0FBSztBQUNwRSxTQUFPLENBQUMsR0FBSSxRQUFRLGlCQUFpQixXQUFXLEtBQUssQ0FBQyxDQUFFO0FBQ3pEO0FBR0EsSUFBTSxlQUFlLENBQUMsVUFBVSxTQUFTO0FBQ3hDLFFBQU0sUUFBUSxTQUFTLGNBQWMsZUFBZSxJQUFJLFlBQVk7QUFDcEUsU0FBTyxRQUFRLE1BQU0sUUFBUTtBQUM5QjtBQUdBLElBQU0sT0FBTyxDQUFDLFNBQVMsWUFBWTtBQUNsQyxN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
