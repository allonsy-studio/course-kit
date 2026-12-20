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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiYXNzZXRzL3NjcmlwdHMvcHJhY3RpY2UuanMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbIi8qXG4gKiBHcmFkaW5nIGZvciBhIHByYWN0aWNlIHdvcmtzaGVldCBwYWdlIChzZWUgZG9jcy9jb21wb25lbnRzLm1kKS5cbiAqXG4gKiBQcm9ncmVzc2l2ZSBlbmhhbmNlbWVudDogdGhlIHBhZ2UgaXMgYSBjb21wbGV0ZSwgcHJpbnRhYmxlIHdvcmtzaGVldCB3aXRoXG4gKiB0aGUgc2NyaXB0IG9mZiBcdTIwMTQgZXZlcnkgY29udHJvbCBpcyBhIHJlYWwgaW5wdXQsIGFuZCB0aGUgYW5zd2VycyBzaXQgYmVoaW5kXG4gKiB0aGUgXCJTaG93IHRoZSBhbnN3ZXJcIiBkaXNjbG9zdXJlcy4gVGhpcyBmaWxlIG9ubHkgYWRkcyB0aGUgY2hlY2tpbmcuXG4gKlxuICogVGhlIGV4cGVjdGVkIGFuc3dlcnMgYXJlIHJlYWQgZnJvbSB0aGUgcmVuZGVyZWQgbWFya3VwIHJhdGhlciB0aGFuIGEgc2Vjb25kXG4gKiBjb3B5IG9mIHRoZSBkYXRhOiBlYWNoIHF1ZXN0aW9uJ3MgYGRhdGEtYW5zd2Vyc2AgYXR0cmlidXRlIGlzIHdyaXR0ZW4gYnkgdGhlXG4gKiB0ZW1wbGF0ZSBmcm9tIHRoZSBzYW1lIG9iamVjdCB0aGUgcXVlc3Rpb25zIGNvbWUgZnJvbS5cbiAqL1xuXG5jb25zdCB7IHQgfSA9IHdpbmRvdy5ja0NvcHk7XG5cbi8qKiBTdHJpcCB0aGUgZGVjb3JhdGlvbiBzdHVkZW50cyBtYXkgb3IgbWF5IG5vdCB0eXBlOiB0YWdzLCBwdW5jdHVhdGlvbiwgY2FzZS4gKi9cbmNvbnN0IG5vcm1hbGl6ZSA9ICh2YWx1ZSkgPT5cblx0dmFsdWVcblx0XHQudG9Mb3dlckNhc2UoKVxuXHRcdC5yZXBsYWNlQWxsKC9bPD4vXS9nLCBcIlwiKVxuXHRcdC5yZXBsYWNlQWxsKC9bXHUwMEI3LDt8XSsvZywgXCIgXCIpXG5cdFx0LnJlcGxhY2VBbGwoL1xccysvZywgXCIgXCIpXG5cdFx0LnRyaW0oKTtcblxuLyogZWxldmVudHkud29ya3NoZWV0cy5qcyBhbnN3ZXJzIGEgYnVpbHQgcGFnZSBmcm9tIGl0cyBvd24ga2V5IGFuZCBoYXMgdG9cbiAgIGNvbXBhcmUgdGhlIHdheSB0aGUgcGFnZSBkb2VzLiBPbmUgY29weSBvZiB0aGUgcnVsZSwgZXhlcmNpc2VkIGJ5IGJvdGguICovXG53aW5kb3cucHJhY3RpY2UgPSB7IG5vcm1hbGl6ZSB9O1xuXG4vKiogVGhlIHdvcmtzaGVldCBhIGNvbnRyb2wgb3IgcXVlc3Rpb24gYmVsb25ncyB0by4gKi9cbmNvbnN0IHJvb3RPZiA9IChlbGVtZW50KSA9PiBlbGVtZW50LmNsb3Nlc3QoXCJbZGF0YS13b3Jrc2hlZXRdXCIpO1xuXG4vKipcbiAqIEBwYXJhbSB7SFRNTEVsZW1lbnR9IHJvb3QgYSBgW2RhdGEtd29ya3NoZWV0XWAgZWxlbWVudFxuICogQHBhcmFtIHtzdHJpbmd9IHNjb3BlIGEgQ1NTIHNlbGVjdG9yIGZvciB0aGUgcmVnaW9uIHRvIGdyYWRlXG4gKi9cbmNvbnN0IHF1ZXN0aW9uc0luID0gKHJvb3QsIHNjb3BlKSA9PiB7XG5cdC8vIFRoZSB3aG9sZS13b3Jrc2hlZXQgc2NvcGUgbmFtZXMgdGhlIHJvb3QgaXRzZWxmLCB3aGljaCBxdWVyeVNlbGVjdG9yIG5ldmVyIHJldHVybnMuXG5cdGNvbnN0IHJlZ2lvbiA9IHJvb3QubWF0Y2hlcyhzY29wZSkgPyByb290IDogcm9vdC5xdWVyeVNlbGVjdG9yKHNjb3BlKTtcblx0cmV0dXJuIFsuLi4ocmVnaW9uPy5xdWVyeVNlbGVjdG9yQWxsKFwiLnF1ZXN0aW9uXCIpID8/IFtdKV07XG59O1xuXG4vKiogVGhlIGNoZWNrZWQgcmFkaW8gaW4gYSBncm91cCwgb3IgbnVsbC4gKi9cbmNvbnN0IGNoZWNrZWRWYWx1ZSA9IChxdWVzdGlvbiwgbmFtZSkgPT4ge1xuXHRjb25zdCBpbnB1dCA9IHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3IoYGlucHV0W25hbWU9XCIke25hbWV9XCJdOmNoZWNrZWRgKTtcblx0cmV0dXJuIGlucHV0ID8gaW5wdXQudmFsdWUgOiBudWxsO1xufTtcblxuLyoqIE1hcmsgYW4gZWxlbWVudCBmb3IgdGhlIGV5ZSBhcyB3ZWxsIGFzIHRoZSB0YWxseS4gKi9cbmNvbnN0IG1hcmsgPSAoZWxlbWVudCwgY29ycmVjdCkgPT4ge1xuXHRpZiAoIWVsZW1lbnQpIHJldHVybjtcblx0ZWxlbWVudC5kYXRhc2V0Lm1hcmsgPSBjb3JyZWN0ID8gXCJyaWdodFwiIDogXCJ3cm9uZ1wiO1xuXHRjb25zdCBrZXkgPSBlbGVtZW50LnF1ZXJ5U2VsZWN0b3IoXCIuYW5zd2VyLWtleVwiKTtcblx0aWYgKGtleSkga2V5LmhpZGRlbiA9IGNvcnJlY3Q7XG59O1xuXG5jb25zdCBjbGVhck1hcmtzID0gKHF1ZXN0aW9uKSA9PiB7XG5cdGZvciAoY29uc3QgbWFya2VkIG9mIHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCJbZGF0YS1tYXJrXVwiKSkgZGVsZXRlIG1hcmtlZC5kYXRhc2V0Lm1hcms7XG5cdGZvciAoY29uc3Qga2V5IG9mIHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCIuYW5zd2VyLWtleVwiKSkga2V5LmhpZGRlbiA9IHRydWU7XG59O1xuXG4vKipcbiAqIFF1ZXN0aW9uIGtpbmRzIHJlZ2lzdGVyIHRoZW1zZWx2ZXM6IGVhY2gga2luZCdzIGNvbXBvbmVudCBjYXJyaWVzIGEgc2NyaXB0IHRoYXQgc2V0c1xuICogYHdpbmRvdy5ja1ByYWN0aWNlLmtpbmRzW2tpbmRdID0geyBncmFkZShxdWVzdGlvbiwga2V5LCBpZCwgaGVscGVycyksIGVuaGFuY2U/KHF1ZXN0aW9uLCBoZWxwZXJzKSB9YC5cbiAqIFRoaXMgc2NyaXB0IHJlYWRzIHRoZSByZWdpc3RyeSB3aGVuIGl0IG5lZWRzIGl0IChhdCBhbiBldmVudCwgYW5kIG9uY2UgdGhlIHBhZ2UgaGFzIGxvYWRlZCksIHNvIGl0IGRvZXMgbm90IG1hdHRlciB3aGljaCBzY3JpcHQgbG9hZHMgZmlyc3QuXG4gKiBBIGtpbmQgd2l0aCBubyBgZ3JhZGVgLCBsaWtlIGBzZWxmY2hlY2tgLCBpcyBsZWZ0IHRvIHRoZSBzdHVkZW50LlxuICovXG5jb25zdCByZWdpc3RyeSA9ICh3aW5kb3cuY2tQcmFjdGljZSA/Pz0geyBraW5kczoge30gfSk7XG5jb25zdCBraW5kcyA9ICgpID0+IHJlZ2lzdHJ5LmtpbmRzO1xuXG4vKiAtLS0tIFN0YXR1cyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAqIHVuYXR0ZW1wdGVkIHwgYW5zd2VyZWQgfCByaWdodCB8IHdyb25nIHwgcGFydGlhbCB8IHNlbGYsIG9uIGBkYXRhLXN0YXRlYFxuICogb2YgdGhlIHF1ZXN0aW9uIGFuZCBvZiBpdHMgZW50cnkgaW4gdGhlIHF1ZXN0aW9uIGxpc3QuICovXG5cbi8qKiBUaGUgY2hpcCBgLS10b25lYCBmb3IgZWFjaCBzdGF0dXMgaW4gdGhlIHJlc3VsdHM7IGFueSBvdGhlciBzdGF0dXMgaXMgdGhlIG5ldXRyYWwgY2hpcC4gKi9cbmNvbnN0IFNUQVRVU19UT05FID0geyByaWdodDogXCJzdWNjZXNzXCIsIHdyb25nOiBcImVycm9yXCIsIHBhcnRpYWw6IFwid2FybmluZ1wiLCB1bmF0dGVtcHRlZDogXCJtdXRlZFwiIH07XG5cbmNvbnN0IFNUQVRVU19LRVkgPSB7XG5cdHVuYXR0ZW1wdGVkOiBcInN0YXR1c1VuYXR0ZW1wdGVkXCIsXG5cdGFuc3dlcmVkOiBcInN0YXR1c0Fuc3dlcmVkXCIsXG5cdHJpZ2h0OiBcInN0YXR1c1JpZ2h0XCIsXG5cdHdyb25nOiBcInN0YXR1c1dyb25nXCIsXG5cdHBhcnRpYWw6IFwic3RhdHVzUGFydGlhbFwiLFxuXHRzZWxmOiBcInN0YXR1c1NlbGZcIixcbn07XG5cbmNvbnN0IGlzR3JhZGFibGUgPSAocXVlc3Rpb24pID0+IHR5cGVvZiBraW5kcygpW3F1ZXN0aW9uLmRhdGFzZXQua2luZF0/LmdyYWRlID09PSBcImZ1bmN0aW9uXCI7XG5cbi8qKiBXaGV0aGVyIGFueSBwYXJ0IG9mIHRoZSBxdWVzdGlvbiBob2xkcyBhIHZhbHVlLiAqL1xuY29uc3QgaGFzVmFsdWUgPSAocXVlc3Rpb24pID0+XG5cdFsuLi5xdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiaW5wdXRbdHlwZT0ncmFkaW8nXVwiKV0uc29tZSgoaW5wdXQpID0+IGlucHV0LmNoZWNrZWQpIHx8XG5cdFsuLi5xdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiaW5wdXRbdHlwZT0ndGV4dCddLCBzZWxlY3RcIildLnNvbWUoKGNvbnRyb2wpID0+IGNvbnRyb2wudmFsdWUudHJpbSgpICE9PSBcIlwiKTtcblxuLyoqIFNldHMgdGhlIHN0YXR1cywgYW5kIHRoZSBjYXJkJ3MgYC0tdG9uZWA6IG11dGVkIHVudGlsIGl0IGlzIGNoZWNrZWQuIEBwYXJhbSB7SFRNTEVsZW1lbnR9IHF1ZXN0aW9uIEBwYXJhbSB7c3RyaW5nfSBzdGF0ZSAqL1xuY29uc3Qgc2V0U3RhdGUgPSAocXVlc3Rpb24sIHN0YXRlKSA9PiB7XG5cdHF1ZXN0aW9uLmRhdGFzZXQuc3RhdGUgPSBzdGF0ZTtcblx0cXVlc3Rpb24uc3R5bGUuc2V0UHJvcGVydHkoXCItLXRvbmVcIiwgU1RBVFVTX1RPTkVbc3RhdGVdID8/IFwibXV0ZWRcIik7XG59O1xuXG4vKiogUmVtb3ZlIHRoZSBmZWVkYmFjayBsaW5lLCBtYXJrcyBhbmQgcmV2ZWFsZWQgcmVhc29uaW5nIG9mIGEgcXVlc3Rpb24uICovXG5mdW5jdGlvbiBjbGVhckZlZWRiYWNrKHF1ZXN0aW9uKSB7XG5cdGNsZWFyTWFya3MocXVlc3Rpb24pO1xuXHRjb25zdCBmZWVkYmFjayA9IHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3IoXCIuZmVlZGJhY2tcIik7XG5cdGZlZWRiYWNrLmhpZGRlbiA9IHRydWU7XG5cdGZlZWRiYWNrLnRleHRDb250ZW50ID0gXCJcIjtcblx0cXVlc3Rpb24ucXVlcnlTZWxlY3RvcihcIi53aHlcIikuaGlkZGVuID0gdHJ1ZTtcbn1cblxuLyoqXG4gKiBHcmFkZSBvbmUgcXVlc3Rpb246IG1hcmsgaXRzIGNvbnRyb2xzLCB3cml0ZSBpdHMgZmVlZGJhY2sgbGluZSwgc2V0IGl0c1xuICogc3RhdHVzLiBRdWVzdGlvbnMgd2l0aCBubyBncmFkZXIgYXJlIGxlZnQgdG8gdGhlIHN0dWRlbnQuXG4gKiBAcGFyYW0ge0hUTUxFbGVtZW50fSBxdWVzdGlvblxuICogQHJldHVybnMge1wicmlnaHRcInxcIndyb25nXCJ8XCJwYXJ0aWFsXCJ8XCJ1bmF0dGVtcHRlZFwifFwic2VsZlwifVxuICovXG5mdW5jdGlvbiBjaGVjayhxdWVzdGlvbikge1xuXHRpZiAoIWlzR3JhZGFibGUocXVlc3Rpb24pKSB7XG5cdFx0Y29uc3QgcmV2ZWFsID0gcXVlc3Rpb24ucXVlcnlTZWxlY3RvcihcIltkYXRhLXJldmVhbF1cIik7XG5cdFx0aWYgKHJldmVhbCkgcmV2ZWFsLm9wZW4gPSB0cnVlO1xuXHRcdHJldHVybiBcInNlbGZcIjtcblx0fVxuXHRjb25zdCB7IGtpbmQsIHF1ZXN0aW9uOiBpZCB9ID0gcXVlc3Rpb24uZGF0YXNldDtcblx0Y2xlYXJNYXJrcyhxdWVzdGlvbik7XG5cdGNvbnN0IHsgYW5zd2VyZWQsIHJpZ2h0LCB0b3RhbCwgYmxhbmsgfSA9IGtpbmRzKClba2luZF0uZ3JhZGUocXVlc3Rpb24sIEpTT04ucGFyc2UocXVlc3Rpb24uZGF0YXNldC5hbnN3ZXJzID8/IFwie31cIiksIGlkLCBoZWxwZXJzKTtcblx0Y29uc3QgZmVlZGJhY2sgPSBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yKFwiLmZlZWRiYWNrXCIpO1xuXHRjb25zdCB3aHkgPSBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yKFwiLndoeVwiKTtcblx0ZmVlZGJhY2suaGlkZGVuID0gZmFsc2U7XG5cblx0aWYgKCFhbnN3ZXJlZCkge1xuXHRcdHNldFN0YXRlKHF1ZXN0aW9uLCBcInVuYXR0ZW1wdGVkXCIpO1xuXHRcdGZlZWRiYWNrLnRleHRDb250ZW50ID0gdChcIndvcmtzaGVldFwiLCBcImZlZWRiYWNrVW5hdHRlbXB0ZWRcIik7XG5cdFx0d2h5LmhpZGRlbiA9IHRydWU7XG5cdFx0cmV0dXJuIFwidW5hdHRlbXB0ZWRcIjtcblx0fVxuXG5cdGNvbnN0IHdyb25nID0gdG90YWwgLSByaWdodCAtIGJsYW5rID4gMDtcblx0Y29uc3Qgc3RhdGUgPSByaWdodCA9PT0gdG90YWwgPyBcInJpZ2h0XCIgOiB3cm9uZyA/IFwid3JvbmdcIiA6IFwicGFydGlhbFwiO1xuXHRzZXRTdGF0ZShxdWVzdGlvbiwgc3RhdGUpO1xuXHRmZWVkYmFjay50ZXh0Q29udGVudCA9XG5cdFx0c3RhdGUgPT09IFwicmlnaHRcIlxuXHRcdFx0PyB0b3RhbCA+IDFcblx0XHRcdFx0PyB0KFwid29ya3NoZWV0XCIsIFwiZmVlZGJhY2tSaWdodEFsbFwiLCB7IHRvdGFsIH0pXG5cdFx0XHRcdDogdChcIndvcmtzaGVldFwiLCBcImZlZWRiYWNrUmlnaHRcIilcblx0XHRcdDogdChcIndvcmtzaGVldFwiLCBcImZlZWRiYWNrUGFydHNcIiwgeyByaWdodCwgdG90YWwgfSkgK1xuXHRcdFx0XHQoYmxhbmsgPiAwID8gdChcImNvbW1vblwiLCBcInNlcFwiKSArIHQoXCJ3b3Jrc2hlZXRcIiwgXCJmZWVkYmFja0JsYW5rXCIsIHsgY291bnQ6IGJsYW5rIH0pIDogXCJcIik7XG5cdHdoeS5oaWRkZW4gPSBmYWxzZTtcblx0cmV0dXJuIHN0YXRlO1xufVxuXG4vKiogQ2xlYXIgb25lIHF1ZXN0aW9uIGJhY2sgdG8gdW5hdHRlbXB0ZWQuICovXG5mdW5jdGlvbiByZXNldChxdWVzdGlvbikge1xuXHRjbGVhckZlZWRiYWNrKHF1ZXN0aW9uKTtcblx0Zm9yIChjb25zdCBpbnB1dCBvZiBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiaW5wdXRbdHlwZT0ncmFkaW8nXVwiKSkgaW5wdXQuY2hlY2tlZCA9IGZhbHNlO1xuXHRmb3IgKGNvbnN0IGlucHV0IG9mIHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCJpbnB1dFt0eXBlPSd0ZXh0J11cIikpIGlucHV0LnZhbHVlID0gXCJcIjtcblx0Zm9yIChjb25zdCBzZWxlY3Qgb2YgcXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChcInNlbGVjdFwiKSkgc2VsZWN0LnZhbHVlID0gXCJcIjtcblx0Zm9yIChjb25zdCByb3cgb2YgcXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChcIltkYXRhLWRyb3BwZWRdLCBbZGF0YS1vdmVyXVwiKSkge1xuXHRcdGRlbGV0ZSByb3cuZGF0YXNldC5kcm9wcGVkO1xuXHRcdGRlbGV0ZSByb3cuZGF0YXNldC5vdmVyO1xuXHR9XG5cdG1hcmtVc2VkV29yZHMocXVlc3Rpb24pO1xuXHRmb3IgKGNvbnN0IGRldGFpbHMgb2YgcXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChcIltkYXRhLXJldmVhbF1cIikpIGRldGFpbHMub3BlbiA9IGZhbHNlO1xuXHRzZXRTdGF0ZShxdWVzdGlvbiwgaXNHcmFkYWJsZShxdWVzdGlvbikgPyBcInVuYXR0ZW1wdGVkXCIgOiBcInNlbGZcIik7XG59XG5cbi8qKiBNaXJyb3IgZWFjaCBxdWVzdGlvbidzIHN0YXR1cyBvbnRvIGl0cyBlbnRyeSBpbiB0aGUgcXVlc3Rpb24gbGlzdC4gKi9cbmZ1bmN0aW9uIHN5bmNOYXYocm9vdCkge1xuXHRmb3IgKGNvbnN0IHF1ZXN0aW9uIG9mIHF1ZXN0aW9uc0luKHJvb3QsIFwiI3dvcmtzaGVldFwiKSkge1xuXHRcdGNvbnN0IGl0ZW0gPSByb290LnF1ZXJ5U2VsZWN0b3IoYFtkYXRhLW5hdi1mb3I9XCIke3F1ZXN0aW9uLmRhdGFzZXQucXVlc3Rpb259XCJdYCk7XG5cdFx0aWYgKCFpdGVtKSBjb250aW51ZTtcblx0XHRjb25zdCBzdGF0ZSA9IHF1ZXN0aW9uLmRhdGFzZXQuc3RhdGUgPz8gXCJ1bmF0dGVtcHRlZFwiO1xuXHRcdGl0ZW0uZGF0YXNldC5zdGF0ZSA9IHN0YXRlO1xuXHRcdGNvbnN0IHN0YXR1cyA9IGl0ZW0ucXVlcnlTZWxlY3RvcihcIi5uYXYtc3RhdHVzXCIpO1xuXHRcdGlmIChzdGF0dXMpIHN0YXR1cy50ZXh0Q29udGVudCA9IHQoXCJ3b3Jrc2hlZXRcIiwgU1RBVFVTX0tFWVtzdGF0ZV0pO1xuXHR9XG59XG5cbi8qIC0tLS0gU2F2ZWQgYW5zd2VycyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAqIGxvY2FsU3RvcmFnZSwgb25lIGtleSBwZXIgcXVlc3Rpb246IGBjay13czp2MTo8c3RvcmFnZS1pZD46PHF1ZXN0aW9uLWlkPmAuXG4gKiBFdmVyeSBhY2Nlc3MgaXMgaW4gdHJ5L2NhdGNoOyB3aXRoIHN0b3JhZ2UgdW5hdmFpbGFibGUgKGEgcHJpdmF0ZSB3aW5kb3csXG4gKiBhIGZpbGU6Ly8gY29weSwgYW4gdXBsb2FkIHRvIGFuIExNUykgdGhlIHBhZ2Ugd29ya3MgYW5kIHNhdmVzIG5vdGhpbmcuICovXG5cbmNvbnN0IFBSRUZJWCA9IFwiY2std3M6djE6XCI7XG5cbi8qKiBkamIyLCBiYXNlIDM2OiBlbm91Z2ggdG8gbm90aWNlIHRoYXQgYSBxdWVzdGlvbidzIGtleSBjaGFuZ2VkLiAqL1xuY29uc3QgaGFzaE9mID0gKHRleHQpID0+IHtcblx0bGV0IGhhc2ggPSA1MzgxO1xuXHRmb3IgKGNvbnN0IGNoYXIgb2YgdGV4dCkgaGFzaCA9ICgoaGFzaCA8PCA1KSArIGhhc2ggKyBjaGFyLmNvZGVQb2ludEF0KDApKSB8IDA7XG5cdHJldHVybiAoaGFzaCA+Pj4gMCkudG9TdHJpbmcoMzYpO1xufTtcblxuY29uc3Qgc3RvcmFnZUtleSA9IChyb290LCBxdWVzdGlvbikgPT4gYCR7UFJFRklYfSR7cm9vdC5kYXRhc2V0LnN0b3JhZ2VJZH06JHtxdWVzdGlvbi5kYXRhc2V0LnF1ZXN0aW9ufWA7XG5cbmNvbnN0IHN0b3JhZ2VHZXQgPSAoa2V5KSA9PiB7XG5cdHRyeSB7XG5cdFx0cmV0dXJuIGxvY2FsU3RvcmFnZS5nZXRJdGVtKGtleSk7XG5cdH0gY2F0Y2gge1xuXHRcdHJldHVybiBudWxsO1xuXHR9XG59O1xuY29uc3Qgc3RvcmFnZVNldCA9IChrZXksIHZhbHVlKSA9PiB7XG5cdHRyeSB7XG5cdFx0bG9jYWxTdG9yYWdlLnNldEl0ZW0oa2V5LCB2YWx1ZSk7XG5cdH0gY2F0Y2gge1xuXHRcdC8vIFN0b3JhZ2UgaXMgdW5hdmFpbGFibGUgb3IgZnVsbDogbm90aGluZyBpcyBzYXZlZC5cblx0fVxufTtcbmNvbnN0IHN0b3JhZ2VSZW1vdmUgPSAoa2V5KSA9PiB7XG5cdHRyeSB7XG5cdFx0bG9jYWxTdG9yYWdlLnJlbW92ZUl0ZW0oa2V5KTtcblx0fSBjYXRjaCB7XG5cdFx0Ly8gTm90aGluZyB0byByZW1vdmUuXG5cdH1cbn07XG5cbi8qKiBUaGUgcXVlc3Rpb24ncyBjdXJyZW50IGFuc3dlcnM6IHJhZGlvcyBieSBgbmFtZWAsIHNlbGVjdHMgYW5kIHRleHRzIGJ5IGJsYW5rLiAqL1xuZnVuY3Rpb24gY29sbGVjdChxdWVzdGlvbikge1xuXHRjb25zdCBhbnN3ZXJzID0ge307XG5cdGZvciAoY29uc3QgaW5wdXQgb2YgcXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChcImlucHV0W3R5cGU9J3JhZGlvJ106Y2hlY2tlZFwiKSkgYW5zd2Vyc1tpbnB1dC5uYW1lXSA9IGlucHV0LnZhbHVlO1xuXHRmb3IgKGNvbnN0IFt0YWcsIHNlbGVjdG9yXSBvZiBbXG5cdFx0W1wic2VsZWN0XCIsIFwic2VsZWN0XCJdLFxuXHRcdFtcInRleHRcIiwgXCJpbnB1dFt0eXBlPSd0ZXh0J11cIl0sXG5cdF0pIHtcblx0XHRmb3IgKGNvbnN0IFtpbmRleCwgY29udHJvbF0gb2YgWy4uLnF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoc2VsZWN0b3IpXS5lbnRyaWVzKCkpIHtcblx0XHRcdGlmIChjb250cm9sLnZhbHVlLnRyaW0oKSAhPT0gXCJcIikgYW5zd2Vyc1tgJHt0YWd9OiR7Y29udHJvbC5kYXRhc2V0LmJsYW5rID8/IGluZGV4fWBdID0gY29udHJvbC52YWx1ZTtcblx0XHR9XG5cdH1cblx0cmV0dXJuIGFuc3dlcnM7XG59XG5cbi8qKiBQdXQgc2F2ZWQgYW5zd2VycyBiYWNrIGludG8gdGhlIHF1ZXN0aW9uJ3MgY29udHJvbHMuICovXG5mdW5jdGlvbiBhcHBseShxdWVzdGlvbiwgYW5zd2Vycykge1xuXHRmb3IgKGNvbnN0IFtrZXksIHZhbHVlXSBvZiBPYmplY3QuZW50cmllcyhhbnN3ZXJzKSkge1xuXHRcdGNvbnN0IFt0YWcsIGJsYW5rXSA9IGtleS5zcGxpdChcIjpcIik7XG5cdFx0aWYgKGJsYW5rID09PSB1bmRlZmluZWQpIHtcblx0XHRcdGNvbnN0IGlucHV0ID0gWy4uLnF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCJpbnB1dFt0eXBlPSdyYWRpbyddXCIpXS5maW5kKChpdGVtKSA9PiBpdGVtLm5hbWUgPT09IGtleSAmJiBpdGVtLnZhbHVlID09PSB2YWx1ZSk7XG5cdFx0XHRpZiAoaW5wdXQpIGlucHV0LmNoZWNrZWQgPSB0cnVlO1xuXHRcdFx0Y29udGludWU7XG5cdFx0fVxuXHRcdGNvbnN0IHNlbGVjdG9yID0gdGFnID09PSBcInNlbGVjdFwiID8gXCJzZWxlY3RcIiA6IFwiaW5wdXRbdHlwZT0ndGV4dCddXCI7XG5cdFx0Y29uc3QgY29udHJvbHMgPSBbLi4ucXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChzZWxlY3RvcildO1xuXHRcdGNvbnN0IGNvbnRyb2wgPSBjb250cm9scy5maW5kKChpdGVtKSA9PiBpdGVtLmRhdGFzZXQuYmxhbmsgPT09IGJsYW5rKSA/PyBjb250cm9sc1tOdW1iZXIoYmxhbmspXTtcblx0XHRpZiAoY29udHJvbCkgY29udHJvbC52YWx1ZSA9IHZhbHVlO1xuXHR9XG5cdG1hcmtVc2VkV29yZHMocXVlc3Rpb24pO1xufVxuXG4vKiogU2F2ZSBhIHF1ZXN0aW9uLCBvciBkcm9wIGl0cyBrZXkgd2hlbiBpdCBpcyBlbXB0eS4gKi9cbmZ1bmN0aW9uIHNhdmUocm9vdCwgcXVlc3Rpb24sIGNoZWNrZWQgPSBmYWxzZSkge1xuXHRjb25zdCBhbnN3ZXJzID0gY29sbGVjdChxdWVzdGlvbik7XG5cdGNvbnN0IGtleSA9IHN0b3JhZ2VLZXkocm9vdCwgcXVlc3Rpb24pO1xuXHRpZiAoIU9iamVjdC5rZXlzKGFuc3dlcnMpLmxlbmd0aCkgcmV0dXJuIHN0b3JhZ2VSZW1vdmUoa2V5KTtcblx0c3RvcmFnZVNldChrZXksIEpTT04uc3RyaW5naWZ5KHsgdjogMSwgaDogaGFzaE9mKHF1ZXN0aW9uLmRhdGFzZXQuYW5zd2VycyA/PyBcIlwiKSwgdDogRGF0ZS5ub3coKSwgY2hlY2tlZCwgYTogYW5zd2VycyB9KSk7XG59XG5cbi8qKiBSZXN0b3JlIGEgd29ya3NoZWV0J3Mgc2F2ZWQgYW5zd2Vycy4gQHJldHVybnMge251bWJlcn0gdGhlIG5ld2VzdCBzYXZlIHRpbWUsIG9yIDAgKi9cbmZ1bmN0aW9uIHJlc3RvcmUocm9vdCkge1xuXHRsZXQgbmV3ZXN0ID0gMDtcblx0Zm9yIChjb25zdCBxdWVzdGlvbiBvZiBxdWVzdGlvbnNJbihyb290LCBcIiN3b3Jrc2hlZXRcIikpIHtcblx0XHRpZiAoIWlzR3JhZGFibGUocXVlc3Rpb24pKSBjb250aW51ZTtcblx0XHRjb25zdCBrZXkgPSBzdG9yYWdlS2V5KHJvb3QsIHF1ZXN0aW9uKTtcblx0XHRjb25zdCByYXcgPSBzdG9yYWdlR2V0KGtleSk7XG5cdFx0aWYgKHJhdyA9PT0gbnVsbCkgY29udGludWU7XG5cdFx0bGV0IHNhdmVkO1xuXHRcdHRyeSB7XG5cdFx0XHRzYXZlZCA9IEpTT04ucGFyc2UocmF3KTtcblx0XHR9IGNhdGNoIHtcblx0XHRcdHNhdmVkID0gbnVsbDtcblx0XHR9XG5cdFx0aWYgKHNhdmVkPy52ICE9PSAxIHx8IHNhdmVkLmggIT09IGhhc2hPZihxdWVzdGlvbi5kYXRhc2V0LmFuc3dlcnMgPz8gXCJcIikgfHwgdHlwZW9mIHNhdmVkLmEgIT09IFwib2JqZWN0XCIpIHtcblx0XHRcdHN0b3JhZ2VSZW1vdmUoa2V5KTtcblx0XHRcdGNvbnRpbnVlO1xuXHRcdH1cblx0XHRhcHBseShxdWVzdGlvbiwgc2F2ZWQuYSk7XG5cdFx0bmV3ZXN0ID0gTWF0aC5tYXgobmV3ZXN0LCBzYXZlZC50ID8/IDApO1xuXHRcdGlmIChzYXZlZC5jaGVja2VkKSBjaGVjayhxdWVzdGlvbik7XG5cdFx0ZWxzZSBzZXRTdGF0ZShxdWVzdGlvbiwgaGFzVmFsdWUocXVlc3Rpb24pID8gXCJhbnN3ZXJlZFwiIDogXCJ1bmF0dGVtcHRlZFwiKTtcblx0fVxuXHRyZXR1cm4gbmV3ZXN0O1xufVxuXG4vKiogT2xkLXNoYXBlIGtleXMgYXJlIGlnbm9yZWQgYW5kIHBydW5lZC4gKi9cbmZ1bmN0aW9uIHBydW5lKCkge1xuXHR0cnkge1xuXHRcdGZvciAoY29uc3Qga2V5IG9mIE9iamVjdC5rZXlzKGxvY2FsU3RvcmFnZSkpIHtcblx0XHRcdGlmIChrZXkuc3RhcnRzV2l0aChcImNrLXdzOlwiKSAmJiAha2V5LnN0YXJ0c1dpdGgoUFJFRklYKSkgbG9jYWxTdG9yYWdlLnJlbW92ZUl0ZW0oa2V5KTtcblx0XHR9XG5cdH0gY2F0Y2gge1xuXHRcdC8vIE5vIHN0b3JhZ2UsIG5vdGhpbmcgdG8gcHJ1bmUuXG5cdH1cbn1cblxuLyogLS0tLSBTY29yZXMgYW5kIHN1bW1hcnkgLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0gKi9cblxuY29uc3QgdGFsbHlGb3IgPSAocm9vdCwgc2NvcGUpID0+IHJvb3QucXVlcnlTZWxlY3RvcihgW2RhdGEtdGFsbHk9XCIke3Njb3BlfVwiXWApO1xuXG4vKiogQHBhcmFtIHtIVE1MRWxlbWVudFtdfSBxdWVzdGlvbnMgKi9cbmZ1bmN0aW9uIGNvdW50cyhxdWVzdGlvbnMpIHtcblx0Y29uc3QgZm91bmQgPSB7IHJpZ2h0OiAwLCB3cm9uZzogMCwgcGFydGlhbDogMCwgdW5hdHRlbXB0ZWQ6IDAsIHNlbGY6IDAsIHRvdGFsOiAwIH07XG5cdGZvciAoY29uc3QgcXVlc3Rpb24gb2YgcXVlc3Rpb25zKSB7XG5cdFx0aWYgKCFpc0dyYWRhYmxlKHF1ZXN0aW9uKSkge1xuXHRcdFx0Zm91bmQuc2VsZiArPSAxO1xuXHRcdFx0Y29udGludWU7XG5cdFx0fVxuXHRcdGZvdW5kLnRvdGFsICs9IDE7XG5cdFx0Y29uc3Qgc3RhdGUgPSBxdWVzdGlvbi5kYXRhc2V0LnN0YXRlO1xuXHRcdGlmIChzdGF0ZSBpbiBmb3VuZCkgZm91bmRbc3RhdGVdICs9IDE7XG5cdFx0ZWxzZSBmb3VuZC51bmF0dGVtcHRlZCArPSAxO1xuXHR9XG5cdHJldHVybiBmb3VuZDtcbn1cblxuLyoqIGAyIG9mIDIzIGNvcnJlY3QgXHUwMEI3IDEgdG8gdHJ5IGFnYWluIFx1MDBCNyAyMCB1bmF0dGVtcHRlZGAgKi9cbmZ1bmN0aW9uIHRhbGx5VGV4dChmb3VuZCkge1xuXHRjb25zdCBwYXJ0cyA9IFt0KFwid29ya3NoZWV0XCIsIFwidGFsbHlDb3JyZWN0XCIsIHsgcmlnaHQ6IGZvdW5kLnJpZ2h0LCB0b3RhbDogZm91bmQudG90YWwgfSldO1xuXHRpZiAoZm91bmQud3JvbmcpIHBhcnRzLnB1c2godChcIndvcmtzaGVldFwiLCBcInRhbGx5V3JvbmdcIiwgeyBjb3VudDogZm91bmQud3JvbmcgfSkpO1xuXHRpZiAoZm91bmQucGFydGlhbCkgcGFydHMucHVzaCh0KFwid29ya3NoZWV0XCIsIFwidGFsbHlQYXJ0aWFsXCIsIHsgY291bnQ6IGZvdW5kLnBhcnRpYWwgfSkpO1xuXHRpZiAoZm91bmQudW5hdHRlbXB0ZWQpIHBhcnRzLnB1c2godChcIndvcmtzaGVldFwiLCBcInRhbGx5VW5hdHRlbXB0ZWRcIiwgeyBjb3VudDogZm91bmQudW5hdHRlbXB0ZWQgfSkpO1xuXHRpZiAoZm91bmQuc2VsZikgcGFydHMucHVzaCh0KFwid29ya3NoZWV0XCIsIFwidGFsbHlTZWxmXCIsIHsgY291bnQ6IGZvdW5kLnNlbGYgfSkpO1xuXHRyZXR1cm4gcGFydHMuam9pbih0KFwiY29tbW9uXCIsIFwic2VwXCIpKTtcbn1cblxuLyoqIFJlcGxhY2UgdGhlIHBhbmVsJ3MgXCJCeSB0b3BpY1wiIGxpc3Q6IGVhY2ggc2VjdGlvbidzIGNvcnJlY3QgY291bnQsIGxpbmtlZCB0byB0aGUgc2VjdGlvbi4gKi9cbmZ1bmN0aW9uIHRvcGljU3VtbWFyeShyb290LCBwYW5lbCwgYmVmb3JlKSB7XG5cdHBhbmVsLnF1ZXJ5U2VsZWN0b3IoXCJbZGF0YS10b3BpYy1zdW1tYXJ5XVwiKT8ucmVtb3ZlKCk7XG5cdGNvbnN0IHJvd3MgPSBbLi4ucm9vdC5xdWVyeVNlbGVjdG9yQWxsKFwiLnByYWN0aWNlLXNlY3Rpb25cIildLm1hcCgoc2VjdGlvbikgPT4ge1xuXHRcdGNvbnN0IGdyYWRlZCA9IFsuLi5zZWN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCIucXVlc3Rpb25cIildLmZpbHRlcihpc0dyYWRhYmxlKTtcblx0XHRjb25zdCByb3cgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KFwicFwiKTtcblx0XHRjb25zdCBsaW5rID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudChcImFcIik7XG5cdFx0bGluay5ocmVmID0gYCMke3NlY3Rpb24uaWR9YDtcblx0XHRsaW5rLnRleHRDb250ZW50ID0gc2VjdGlvbi5xdWVyeVNlbGVjdG9yKFwiaDIgc3BhbjpsYXN0LWNoaWxkXCIpPy50ZXh0Q29udGVudCA/PyBzZWN0aW9uLmlkO1xuXHRcdGNvbnN0IHJpZ2h0ID0gZ3JhZGVkLmZpbHRlcigocXVlc3Rpb24pID0+IHF1ZXN0aW9uLmRhdGFzZXQuc3RhdGUgPT09IFwicmlnaHRcIikubGVuZ3RoO1xuXHRcdHJvdy5hcHBlbmQobGluaywgXCIgXCIsIHQoXCJ3b3Jrc2hlZXRcIiwgXCJ0b3BpY1Njb3JlXCIsIHsgcmlnaHQsIHRvdGFsOiBncmFkZWQubGVuZ3RoIH0pKTtcblx0XHRyZXR1cm4gcm93O1xuXHR9KTtcblx0aWYgKHJvd3MubGVuZ3RoIDwgMikgcmV0dXJuO1xuXHRjb25zdCB3cmFwID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudChcImRpdlwiKTtcblx0d3JhcC5kYXRhc2V0LnRvcGljU3VtbWFyeSA9IFwiXCI7XG5cdHdyYXAuY2xhc3NOYW1lID0gXCJ0b3BpYy1zdW1tYXJ5XCI7XG5cdGNvbnN0IGhlYWRpbmcgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KFwiaDNcIik7XG5cdGhlYWRpbmcudGV4dENvbnRlbnQgPSB0KFwid29ya3NoZWV0XCIsIFwicmVzdWx0c0J5VG9waWNcIik7XG5cdHdyYXAuYXBwZW5kKGhlYWRpbmcsIC4uLnJvd3MpO1xuXHRiZWZvcmUuYmVmb3JlKHdyYXApO1xufVxuXG4vKiogRmlsbCBhbmQgc2hvdyB0aGUgcmVzdWx0cyBwYW5lbCB3aXRoIGV2ZXJ5IHF1ZXN0aW9uLiAqL1xuZnVuY3Rpb24gc3VtbWFyaXplKHJvb3QsIGZvdW5kLCBxdWVzdGlvbnMpIHtcblx0Y29uc3QgcGFuZWwgPSByb290LnF1ZXJ5U2VsZWN0b3IoXCJbZGF0YS1zdW1tYXJ5XVwiKTtcblx0aWYgKCFwYW5lbCkgcmV0dXJuO1xuXHRwYW5lbC5xdWVyeVNlbGVjdG9yKFwiW2RhdGEtc2NvcmVdXCIpLnRleHRDb250ZW50ID0gU3RyaW5nKGZvdW5kLnJpZ2h0KTtcblx0cGFuZWwucXVlcnlTZWxlY3RvcihcIltkYXRhLXNjb3JlLW9mXVwiKS50ZXh0Q29udGVudCA9IHQoXCJ3b3Jrc2hlZXRcIiwgXCJzY29yZU9mXCIsIHsgdG90YWw6IGZvdW5kLnRvdGFsIH0pO1xuXHRjb25zdCBsaXN0ID0gcGFuZWwucXVlcnlTZWxlY3RvcihcIltkYXRhLXN1bW1hcnktbGlzdF1cIik7XG5cdGxpc3QucmVwbGFjZUNoaWxkcmVuKCk7XG5cdHRvcGljU3VtbWFyeShyb290LCBwYW5lbCwgbGlzdCk7XG5cdGZvciAoY29uc3QgcXVlc3Rpb24gb2YgcXVlc3Rpb25zKSB7XG5cdFx0Y29uc3Qgc3RhdHVzID0gaXNHcmFkYWJsZShxdWVzdGlvbikgPyAocXVlc3Rpb24uZGF0YXNldC5zdGF0ZSA/PyBcInVuYXR0ZW1wdGVkXCIpIDogXCJzZWxmXCI7XG5cdFx0Y29uc3QgaXRlbSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJsaVwiKTtcblx0XHRpdGVtLmRhdGFzZXQuc3RhdHVzID0gc3RhdHVzO1xuXHRcdGlmIChTVEFUVVNfVE9ORVtzdGF0dXNdKSBpdGVtLnN0eWxlLnNldFByb3BlcnR5KFwiLS10b25lXCIsIFNUQVRVU19UT05FW3N0YXR1c10pO1xuXHRcdGNvbnN0IGNoaXAgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KFwic3BhblwiKTtcblx0XHRjaGlwLmNsYXNzTmFtZSA9IFwiY2hpcFwiO1xuXHRcdGNvbnN0IGxpbmsgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KFwiYVwiKTtcblx0XHRsaW5rLmhyZWYgPSBgI3EtJHtxdWVzdGlvbi5kYXRhc2V0LnF1ZXN0aW9ufWA7XG5cdFx0bGluay50ZXh0Q29udGVudCA9IHF1ZXN0aW9uLmRhdGFzZXQucXVlc3Rpb247XG5cdFx0Y29uc3QgbGFiZWwgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KFwic3BhblwiKTtcblx0XHRsYWJlbC50ZXh0Q29udGVudCA9IHQoXCJ3b3Jrc2hlZXRcIiwgU1RBVFVTX0tFWVtzdGF0dXNdKTtcblx0XHRjaGlwLmFwcGVuZChsaW5rLCBcIiBcIiwgbGFiZWwpO1xuXHRcdGl0ZW0uYXBwZW5kKGNoaXApO1xuXHRcdGxpc3QuYXBwZW5kKGl0ZW0pO1xuXHR9XG5cdHBhbmVsLnF1ZXJ5U2VsZWN0b3IoXCJbZGF0YS1yZXRyeV1cIikuaGlkZGVuID0gIShmb3VuZC53cm9uZyB8fCBmb3VuZC5wYXJ0aWFsIHx8IGZvdW5kLnVuYXR0ZW1wdGVkKTtcblx0cGFuZWwuaGlkZGVuID0gZmFsc2U7XG5cdGNvbnN0IGhlYWRpbmcgPSBwYW5lbC5xdWVyeVNlbGVjdG9yKFwiaDJcIik7XG5cdGhlYWRpbmcudGFiSW5kZXggPSAtMTtcblx0aGVhZGluZy5mb2N1cygpO1xufVxuXG5jb25zdCBoaWRlU3VtbWFyeSA9IChyb290KSA9PiB7XG5cdGNvbnN0IHBhbmVsID0gcm9vdC5xdWVyeVNlbGVjdG9yKFwiW2RhdGEtc3VtbWFyeV1cIik7XG5cdGlmIChwYW5lbCkgcGFuZWwuaGlkZGVuID0gdHJ1ZTtcbn07XG5cbmNvbnN0IHByZWZlcnNSZWR1Y2VkTW90aW9uID0gKCkgPT4gd2luZG93Lm1hdGNoTWVkaWEoXCIocHJlZmVycy1yZWR1Y2VkLW1vdGlvbjogcmVkdWNlKVwiKS5tYXRjaGVzO1xuXG5kb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKFwiY2xpY2tcIiwgKGV2ZW50KSA9PiB7XG5cdGNvbnN0IGNoZWNrQnV0dG9uID0gZXZlbnQudGFyZ2V0LmNsb3Nlc3QoXCJbZGF0YS1jaGVja11cIik7XG5cdGlmIChjaGVja0J1dHRvbikge1xuXHRcdGNvbnN0IHJvb3QgPSByb290T2YoY2hlY2tCdXR0b24pO1xuXHRcdGNvbnN0IHNjb3BlID0gY2hlY2tCdXR0b24uZGF0YXNldC5jaGVjaztcblx0XHRjb25zdCByZXN1bHRzUGFuZWwgPSByb290LnF1ZXJ5U2VsZWN0b3IoXCJbZGF0YS1zdW1tYXJ5XVwiKTtcblx0XHRpZiAoc2NvcGUgPT09IFwiI3dvcmtzaGVldFwiICYmIHJlc3VsdHNQYW5lbCAmJiAhcmVzdWx0c1BhbmVsLmhpZGRlbikge1xuXHRcdFx0cmVzdWx0c1BhbmVsLmhpZGRlbiA9IHRydWU7XG5cdFx0XHRyZXR1cm47XG5cdFx0fVxuXHRcdGNvbnN0IHF1ZXN0aW9ucyA9IHF1ZXN0aW9uc0luKHJvb3QsIHNjb3BlKTtcblx0XHRmb3IgKGNvbnN0IHF1ZXN0aW9uIG9mIHF1ZXN0aW9ucykge1xuXHRcdFx0Y2hlY2socXVlc3Rpb24pO1xuXHRcdFx0aWYgKGlzR3JhZGFibGUocXVlc3Rpb24pKSBzYXZlKHJvb3QsIHF1ZXN0aW9uLCB0cnVlKTtcblx0XHR9XG5cdFx0Y29uc3QgZm91bmQgPSBjb3VudHMocXVlc3Rpb25zKTtcblx0XHRjb25zdCB0YWxseSA9IHRhbGx5Rm9yKHJvb3QsIHNjb3BlKTtcblx0XHRpZiAodGFsbHkpIHRhbGx5LnRleHRDb250ZW50ID0gdGFsbHlUZXh0KGZvdW5kKTtcblx0XHRpZiAoc2NvcGUgPT09IFwiI3dvcmtzaGVldFwiKSBzdW1tYXJpemUocm9vdCwgZm91bmQsIHF1ZXN0aW9ucyk7XG5cdFx0c3luY05hdihyb290KTtcblx0XHRyZXR1cm47XG5cdH1cblxuXHRjb25zdCBvbmVCdXR0b24gPSBldmVudC50YXJnZXQuY2xvc2VzdChcIltkYXRhLWNoZWNrLW9uZV1cIik7XG5cdGlmIChvbmVCdXR0b24pIHtcblx0XHRjb25zdCByb290ID0gcm9vdE9mKG9uZUJ1dHRvbik7XG5cdFx0Y29uc3QgcXVlc3Rpb24gPSBvbmVCdXR0b24uY2xvc2VzdChcIi5xdWVzdGlvblwiKTtcblx0XHRjaGVjayhxdWVzdGlvbik7XG5cdFx0aWYgKGlzR3JhZGFibGUocXVlc3Rpb24pKSBzYXZlKHJvb3QsIHF1ZXN0aW9uLCB0cnVlKTtcblx0XHRzeW5jTmF2KHJvb3QpO1xuXHRcdHJldHVybjtcblx0fVxuXG5cdGNvbnN0IHJldHJ5QnV0dG9uID0gZXZlbnQudGFyZ2V0LmNsb3Nlc3QoXCJbZGF0YS1yZXRyeV1cIik7XG5cdGlmIChyZXRyeUJ1dHRvbikge1xuXHRcdGNvbnN0IHJvb3QgPSByb290T2YocmV0cnlCdXR0b24pO1xuXHRcdGNvbnN0IHF1ZXN0aW9ucyA9IHF1ZXN0aW9uc0luKHJvb3QsIHJldHJ5QnV0dG9uLmRhdGFzZXQucmV0cnkpO1xuXHRcdGNvbnN0IGZvdW5kID0gY291bnRzKHF1ZXN0aW9ucyk7XG5cdFx0Zm9yIChjb25zdCBxdWVzdGlvbiBvZiBxdWVzdGlvbnMpIHtcblx0XHRcdGlmIChxdWVzdGlvbi5kYXRhc2V0LnN0YXRlICE9PSBcIndyb25nXCIgJiYgcXVlc3Rpb24uZGF0YXNldC5zdGF0ZSAhPT0gXCJwYXJ0aWFsXCIpIGNvbnRpbnVlO1xuXHRcdFx0cmVzZXQocXVlc3Rpb24pO1xuXHRcdFx0c3RvcmFnZVJlbW92ZShzdG9yYWdlS2V5KHJvb3QsIHF1ZXN0aW9uKSk7XG5cdFx0fVxuXHRcdGhpZGVTdW1tYXJ5KHJvb3QpO1xuXHRcdGNvbnN0IHRhbGx5ID0gdGFsbHlGb3Iocm9vdCwgcmV0cnlCdXR0b24uZGF0YXNldC5yZXRyeSk7XG5cdFx0aWYgKHRhbGx5KSB0YWxseS50ZXh0Q29udGVudCA9IHQoXCJ3b3Jrc2hlZXRcIiwgXCJyZXRyeUNvdW50XCIsIHsgY291bnQ6IGZvdW5kLndyb25nICsgZm91bmQucGFydGlhbCArIGZvdW5kLnVuYXR0ZW1wdGVkIH0pO1xuXHRcdHN5bmNOYXYocm9vdCk7XG5cdFx0Y29uc3QgZmlyc3QgPSBxdWVzdGlvbnMuZmluZCgocXVlc3Rpb24pID0+IGlzR3JhZGFibGUocXVlc3Rpb24pICYmIHF1ZXN0aW9uLmRhdGFzZXQuc3RhdGUgIT09IFwicmlnaHRcIik7XG5cdFx0Y29uc3QgY29udHJvbCA9IGZpcnN0Py5xdWVyeVNlbGVjdG9yKFwiaW5wdXQsIHNlbGVjdCwgdGV4dGFyZWFcIik7XG5cdFx0aWYgKGNvbnRyb2wpIHtcblx0XHRcdGNvbnRyb2wuZm9jdXMoKTtcblx0XHRcdGNvbnRyb2wuc2Nyb2xsSW50b1ZpZXcoeyBibG9jazogXCJjZW50ZXJcIiwgYmVoYXZpb3I6IHByZWZlcnNSZWR1Y2VkTW90aW9uKCkgPyBcImF1dG9cIiA6IFwic21vb3RoXCIgfSk7XG5cdFx0fVxuXHRcdHJldHVybjtcblx0fVxuXG5cdGNvbnN0IHJlc2V0QnV0dG9uID0gZXZlbnQudGFyZ2V0LmNsb3Nlc3QoXCJbZGF0YS1yZXNldF1cIik7XG5cdGlmIChyZXNldEJ1dHRvbikge1xuXHRcdGlmICghd2luZG93LmNvbmZpcm0ocmVzZXRCdXR0b24uZGF0YXNldC5jb25maXJtKSkgcmV0dXJuO1xuXHRcdGNvbnN0IHJvb3QgPSByb290T2YocmVzZXRCdXR0b24pO1xuXHRcdGNvbnN0IHNjb3BlID0gcmVzZXRCdXR0b24uZGF0YXNldC5yZXNldDtcblx0XHRmb3IgKGNvbnN0IHF1ZXN0aW9uIG9mIHF1ZXN0aW9uc0luKHJvb3QsIHNjb3BlKSkge1xuXHRcdFx0cmVzZXQocXVlc3Rpb24pO1xuXHRcdFx0c3RvcmFnZVJlbW92ZShzdG9yYWdlS2V5KHJvb3QsIHF1ZXN0aW9uKSk7XG5cdFx0fVxuXHRcdGNvbnN0IHRhbGx5ID0gdGFsbHlGb3Iocm9vdCwgc2NvcGUpO1xuXHRcdGlmICh0YWxseSkgdGFsbHkudGV4dENvbnRlbnQgPSBcIlwiO1xuXHRcdGhpZGVTdW1tYXJ5KHJvb3QpO1xuXHRcdGlmIChzY29wZSA9PT0gXCIjd29ya3NoZWV0XCIpIHtcblx0XHRcdGNvbnN0IG5vdGUgPSByb290LnF1ZXJ5U2VsZWN0b3IoXCJbZGF0YS1yZXN0b3JlLW5vdGVdXCIpO1xuXHRcdFx0aWYgKG5vdGUpIG5vdGUuaGlkZGVuID0gdHJ1ZTtcblx0XHR9XG5cdFx0c3luY05hdihyb290KTtcblx0fVxufSk7XG5cbi8qIEVkaXRpbmcgYW4gYW5zd2VyOiB0aGUgb2xkIHZlcmRpY3Qgbm8gbG9uZ2VyIGFwcGxpZXMuIE5vdGhpbmcgaXMgcmVncmFkZWQuICovXG5jb25zdCBvbkVkaXQgPSAoZXZlbnQpID0+IHtcblx0Y29uc3QgcXVlc3Rpb24gPSBldmVudC50YXJnZXQuY2xvc2VzdD8uKFwiLnF1ZXN0aW9uXCIpO1xuXHRpZiAoIXF1ZXN0aW9uIHx8ICFpc0dyYWRhYmxlKHF1ZXN0aW9uKSkgcmV0dXJuO1xuXHRjb25zdCByb290ID0gcm9vdE9mKHF1ZXN0aW9uKTtcblx0aWYgKCFyb290KSByZXR1cm47XG5cdGNsZWFyRmVlZGJhY2socXVlc3Rpb24pO1xuXHRzZXRTdGF0ZShxdWVzdGlvbiwgaGFzVmFsdWUocXVlc3Rpb24pID8gXCJhbnN3ZXJlZFwiIDogXCJ1bmF0dGVtcHRlZFwiKTtcblx0c2F2ZShyb290LCBxdWVzdGlvbiwgZmFsc2UpO1xuXHRzeW5jTmF2KHJvb3QpO1xufTtcbmRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoXCJpbnB1dFwiLCBvbkVkaXQpO1xuZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcihcImNoYW5nZVwiLCBvbkVkaXQpO1xuXG4vKiBDaXRhdGlvbiBwYW5lbHMgYXJlIGFuIGV4Y2x1c2l2ZSBncm91cCB0aHJvdWdoIGA8ZGV0YWlscyBuYW1lPmA7IEVzY2FwZVxuICAgY2xvc2VzIHdoaWNoZXZlciBpcyBvcGVuLiAqL1xuZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcihcImtleWRvd25cIiwgKGV2ZW50KSA9PiB7XG5cdGlmIChldmVudC5rZXkgIT09IFwiRXNjYXBlXCIpIHJldHVybjtcblx0Zm9yIChjb25zdCBvcGVuIG9mIGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoXCIuY2l0ZVtvcGVuXVwiKSkgb3Blbi5vcGVuID0gZmFsc2U7XG59KTtcblxuLypcbiAqIERyYWcgYW5kIGRyb3AsIGZvciB0aGUgcXVlc3Rpb25zIHdob3NlIGRhdGEgYXNrcyBmb3IgaXQuXG4gKlxuICogQSBwb2ludGVyIGFmZm9yZGFuY2UgbGF5ZXJlZCBvdmVyIHRoZSByZWFsIGNvbnRyb2wsIG5ldmVyIGEgcmVwbGFjZW1lbnQgZm9yXG4gKiBpdDogdGhlIDxzZWxlY3Q+IG9yIHRleHQgaW5wdXQgc3RheXMgdGhlIGtleWJvYXJkLCB0b3VjaCBhbmQgc2NyZWVuLXJlYWRlclxuICogcGF0aCAoSFRNTDUgZHJhZyBldmVudHMgZG8gbm90IGZpcmUgZnJvbSB0b3VjaCksIGFuZCBhIGRyb3AganVzdCBzZXRzIGl0c1xuICogdmFsdWUuIE5vdGhpbmcgaGVyZSBpcyBuZWVkZWQgdG8gYW5zd2VyIGEgcXVlc3Rpb24uXG4gKi9cbmNvbnN0IERST1BQRURfTVMgPSA3MDA7XG5cbi8qKiBNYXJrIHRoZSBiYW5rIHdvcmRzIHRoYXQgYWxyZWFkeSBhcHBlYXIgaW4gdGhpcyBxdWVzdGlvbidzIGJsYW5rcy4gKi9cbmZ1bmN0aW9uIG1hcmtVc2VkV29yZHMocXVlc3Rpb24pIHtcblx0Y29uc3QgYmFuayA9IHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCIud29yZC1iYW5rIC53b3JkW2RhdGEtd29yZF1cIik7XG5cdGlmICghYmFuay5sZW5ndGgpIHJldHVybjtcblx0Y29uc3QgdHlwZWQgPSBbLi4ucXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChcIi5ibGFua3MgaW5wdXRbdHlwZT0ndGV4dCddXCIpXVxuXHRcdC5mbGF0TWFwKChpbnB1dCkgPT4gbm9ybWFsaXplKGlucHV0LnZhbHVlKS5zcGxpdChcIiBcIikpXG5cdFx0LmZpbHRlcihCb29sZWFuKTtcblx0Zm9yIChjb25zdCB3b3JkIG9mIGJhbmspIHtcblx0XHRpZiAodHlwZWQuaW5jbHVkZXMobm9ybWFsaXplKHdvcmQuZGF0YXNldC53b3JkKSkpIHdvcmQuZGF0YXNldC51c2VkID0gXCJcIjtcblx0XHRlbHNlIGRlbGV0ZSB3b3JkLmRhdGFzZXQudXNlZDtcblx0fVxufVxuXG4vKiBUaGUgYmFuayBlbnRyaWVzIGFuZCByb3dzIG9mIG9uZSBxdWVzdGlvbiB0aGF0IHRha2UgZHJvcHM6IGEgbWF0Y2ggYW5kIGEgZmlsbCBzaGFyZSB0aGlzLiAqL1xuZnVuY3Rpb24gZHJhZ0Ryb3AocXVlc3Rpb24pIHtcblx0Zm9yIChjb25zdCBjaGlwIG9mIHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoJ1tkcmFnZ2FibGU9XCJ0cnVlXCJdW2RhdGEtbGV0dGVyXSwgW2RyYWdnYWJsZT1cInRydWVcIl1bZGF0YS13b3JkXScpKSB7XG5cdFx0Y29uc3QgcGF5bG9hZCA9IGNoaXAuZGF0YXNldC5sZXR0ZXIgPz8gY2hpcC5kYXRhc2V0LndvcmQ7XG5cdFx0Y2hpcC5hZGRFdmVudExpc3RlbmVyKFwiZHJhZ3N0YXJ0XCIsIChldmVudCkgPT4ge1xuXHRcdFx0ZXZlbnQuZGF0YVRyYW5zZmVyLnNldERhdGEoXCJ0ZXh0L3BsYWluXCIsIHBheWxvYWQpO1xuXHRcdFx0ZXZlbnQuZGF0YVRyYW5zZmVyLmVmZmVjdEFsbG93ZWQgPSBcImNvcHlcIjtcblx0XHRcdGNoaXAuZGF0YXNldC5kcmFnZ2luZyA9IFwiXCI7XG5cdFx0fSk7XG5cdFx0Y2hpcC5hZGRFdmVudExpc3RlbmVyKFwiZHJhZ2VuZFwiLCAoKSA9PiBkZWxldGUgY2hpcC5kYXRhc2V0LmRyYWdnaW5nKTtcblx0fVxuXHRmb3IgKGNvbnN0IHJvdyBvZiBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiW2RhdGEtZHJvcF1cIikpIHtcblx0XHQvLyBUaGUgZHJvcCBvbmx5IGxhbmRzIGlmIGRyYWdvdmVyIGNhbmNlbHMgdGhlIGRlZmF1bHQuXG5cdFx0cm93LmFkZEV2ZW50TGlzdGVuZXIoXCJkcmFnb3ZlclwiLCAoZXZlbnQpID0+IHtcblx0XHRcdGV2ZW50LnByZXZlbnREZWZhdWx0KCk7XG5cdFx0XHRldmVudC5kYXRhVHJhbnNmZXIuZHJvcEVmZmVjdCA9IFwiY29weVwiO1xuXHRcdFx0cm93LmRhdGFzZXQub3ZlciA9IFwiXCI7XG5cdFx0fSk7XG5cdFx0cm93LmFkZEV2ZW50TGlzdGVuZXIoXCJkcmFnbGVhdmVcIiwgKGV2ZW50KSA9PiB7XG5cdFx0XHRpZiAoIXJvdy5jb250YWlucyhldmVudC5yZWxhdGVkVGFyZ2V0KSkgZGVsZXRlIHJvdy5kYXRhc2V0Lm92ZXI7XG5cdFx0fSk7XG5cdFx0cm93LmFkZEV2ZW50TGlzdGVuZXIoXCJkcm9wXCIsIChldmVudCkgPT4ge1xuXHRcdFx0ZXZlbnQucHJldmVudERlZmF1bHQoKTtcblx0XHRcdGRlbGV0ZSByb3cuZGF0YXNldC5vdmVyO1xuXHRcdFx0Y29uc3QgZHJvcHBlZCA9IGV2ZW50LmRhdGFUcmFuc2Zlci5nZXREYXRhKFwidGV4dC9wbGFpblwiKTtcblx0XHRcdGlmICghZHJvcHBlZCB8fCAhYXBwbHlEcm9wKHJvdywgZHJvcHBlZCkpIHJldHVybjtcblx0XHRcdHJvdy5kYXRhc2V0LmRyb3BwZWQgPSBcIlwiO1xuXHRcdFx0c2V0VGltZW91dCgoKSA9PiBkZWxldGUgcm93LmRhdGFzZXQuZHJvcHBlZCwgRFJPUFBFRF9NUyk7XG5cdFx0XHRtYXJrVXNlZFdvcmRzKHJvdy5jbG9zZXN0KFwiLnF1ZXN0aW9uXCIpKTtcblx0XHR9KTtcblx0fVxufVxuXG4vKipcbiAqIEFwcGx5IGEgZHJvcHBlZCB2YWx1ZSB0byB0aGUgcm93J3MgY29udHJvbC5cbiAqIEEgc2VsZWN0IHRha2VzIHRoZSBsZXR0ZXIgb3V0cmlnaHQ7IGEgdGV4dCBibGFuayBhcHBlbmRzLCBiZWNhdXNlIG9uZSBvZlxuICogdGhlbSBob2xkcyB0aHJlZSB3b3Jkcy5cbiAqIEByZXR1cm5zIHtib29sZWFufSB3aGV0aGVyIGFueXRoaW5nIHdhcyBzZXRcbiAqL1xuZnVuY3Rpb24gYXBwbHlEcm9wKHJvdywgZHJvcHBlZCkge1xuXHRjb25zdCBzZWxlY3QgPSByb3cucXVlcnlTZWxlY3RvcihcInNlbGVjdFwiKTtcblx0aWYgKHNlbGVjdCkge1xuXHRcdGlmICghWy4uLnNlbGVjdC5vcHRpb25zXS5zb21lKChvcHRpb24pID0+IG9wdGlvbi52YWx1ZSA9PT0gZHJvcHBlZCkpIHJldHVybiBmYWxzZTtcblx0XHRzZWxlY3QudmFsdWUgPSBkcm9wcGVkO1xuXHRcdHNlbGVjdC5kaXNwYXRjaEV2ZW50KG5ldyBFdmVudChcImNoYW5nZVwiLCB7IGJ1YmJsZXM6IHRydWUgfSkpO1xuXHRcdHJldHVybiB0cnVlO1xuXHR9XG5cblx0Y29uc3QgaW5wdXQgPSByb3cucXVlcnlTZWxlY3RvcihcImlucHV0W3R5cGU9J3RleHQnXVwiKTtcblx0aWYgKCFpbnB1dCkgcmV0dXJuIGZhbHNlO1xuXHRjb25zdCBjdXJyZW50ID0gaW5wdXQudmFsdWUudHJpbSgpO1xuXHRpZiAobm9ybWFsaXplKGN1cnJlbnQpLnNwbGl0KFwiIFwiKS5pbmNsdWRlcyhub3JtYWxpemUoZHJvcHBlZCkpKSByZXR1cm4gZmFsc2U7XG5cdGlucHV0LnZhbHVlID0gY3VycmVudCA/IGAke2N1cnJlbnR9LCAke2Ryb3BwZWR9YCA6IGRyb3BwZWQ7XG5cdGlucHV0LmRpc3BhdGNoRXZlbnQobmV3IEV2ZW50KFwiaW5wdXRcIiwgeyBidWJibGVzOiB0cnVlIH0pKTtcblx0cmV0dXJuIHRydWU7XG59XG5cbi8qKlxuICogV2hpbGUgdGhlIHJlc3VsdHMgcGFuZWwgc2hvd3MsIFNlZSByZXN1bHRzIHJlYWRzIEhpZGUgcmVzdWx0cyBhbmQgaGlkZXMgaXQuIFRoZSBwYW5lbCBpcyB3YXRjaGVkIHJhdGhlciB0aGFuIHRoZSBjbGljaywgc28gQ2xlYXIgbXkgYW5zd2VycyBhbmQgVHJ5IG1pc3NlZCBxdWVzdGlvbnMgcmVzdG9yZSB0aGUgbGFiZWwgdG9vLlxuICogQHBhcmFtIHtIVE1MRWxlbWVudH0gcm9vdCBhIGBbZGF0YS13b3Jrc2hlZXRdYCBlbGVtZW50XG4gKi9cbmZ1bmN0aW9uIGluaXRSZXN1bHRzVG9nZ2xlKHJvb3QpIHtcblx0Y29uc3QgYnV0dG9uID0gcm9vdC5xdWVyeVNlbGVjdG9yKCdbZGF0YS1jaGVjaz1cIiN3b3Jrc2hlZXRcIl0nKTtcblx0Y29uc3QgcGFuZWwgPSByb290LnF1ZXJ5U2VsZWN0b3IoXCJbZGF0YS1zdW1tYXJ5XVwiKTtcblx0aWYgKCFidXR0b24gfHwgIXBhbmVsKSByZXR1cm47XG5cdGNvbnN0IHNob3dMYWJlbCA9IGJ1dHRvbi50ZXh0Q29udGVudDtcblx0Y29uc3Qgc3luYyA9ICgpID0+IHtcblx0XHRidXR0b24udGV4dENvbnRlbnQgPSBwYW5lbC5oaWRkZW4gPyBzaG93TGFiZWwgOiB0KFwid29ya3NoZWV0XCIsIFwiaGlkZVJlc3VsdHNcIik7XG5cdFx0YnV0dG9uLnNldEF0dHJpYnV0ZShcImFyaWEtZXhwYW5kZWRcIiwgU3RyaW5nKCFwYW5lbC5oaWRkZW4pKTtcblx0fTtcblx0bmV3IE11dGF0aW9uT2JzZXJ2ZXIoc3luYykub2JzZXJ2ZShwYW5lbCwgeyBhdHRyaWJ1dGVzOiB0cnVlLCBhdHRyaWJ1dGVGaWx0ZXI6IFtcImhpZGRlblwiXSB9KTtcblx0c3luYygpO1xufVxuXG4vKipcbiAqIEEgdGVybSdzIGRlZmluaXRpb24gYWxzbyBvcGVucyBvbiBob3Zlci4gQnJvd3NlcnMgd2l0aCBpbnRlcmVzdCBpbnZva2VycyBkbyBpdCBuYXRpdmVseSAodGhlIGJ1dHRvbidzIGBpbnRlcmVzdGZvcmAgYW5kIHRoZSBgaW50ZXJlc3QtZGVsYXlgIGluIHByYWN0aWNlLXRlcm1zLndlYmMpLiBFbHNld2hlcmUgdGhpcyBkb2VzIHRoZSBzYW1lIHdpdGggYSBiZWF0IGJlZm9yZSBvcGVuaW5nLCBzbyBhIHBvaW50ZXIgc3dlZXBpbmcgYWNyb3NzIHRoZSBiYW5rIG9wZW5zIG5vdGhpbmcsIGFuZCBhIGdyYWNlIGJlZm9yZSBjbG9zaW5nLCBzbyB0aGUgcG9pbnRlciBjYW4gcmVhY2ggdGhlIHNsaWRlIGxpbmsuIE9ubHkgYSBmaW5lIGhvdmVyaW5nIHBvaW50ZXI7IGNsaWNrLCB0YXAsIGtleWJvYXJkIGFuZCBFc2NhcGUga2VlcCB3b3JraW5nIHRocm91Z2ggdGhlIHBvcG92ZXIsIGFuZCBhIGRlZmluaXRpb24gb3BlbmVkIGJ5IGNsaWNrIHN0YXlzIHVudGlsIGRpc21pc3NlZC5cbiAqL1xuZnVuY3Rpb24gaW5pdFRlcm1zKCkge1xuXHRpZiAoT2JqZWN0Lmhhc093bihIVE1MQnV0dG9uRWxlbWVudC5wcm90b3R5cGUsIFwiaW50ZXJlc3RGb3JFbGVtZW50XCIpKSByZXR1cm47XG5cdGNvbnN0IE9QRU5fREVMQVkgPSA0MDA7XG5cdGNvbnN0IENMT1NFX0RFTEFZID0gMjUwO1xuXHRjb25zdCBob3ZlcmluZyA9IG1hdGNoTWVkaWEoXCIoaG92ZXI6IGhvdmVyKSBhbmQgKHBvaW50ZXI6IGZpbmUpXCIpO1xuXHRkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKFwiW2RhdGEtd29ya3NoZWV0XSAudGVybS1iYW5rIGxpXCIpLmZvckVhY2goKGl0ZW0sIGluZGV4KSA9PiB7XG5cdFx0Y29uc3QgdGVybSA9IGl0ZW0ucXVlcnlTZWxlY3RvcihcImJ1dHRvbi50ZXJtXCIpO1xuXHRcdGNvbnN0IGRlZmluaXRpb24gPSBpdGVtLnF1ZXJ5U2VsZWN0b3IoXCJbcG9wb3Zlcl1cIik7XG5cdFx0aWYgKCF0ZXJtIHx8ICFkZWZpbml0aW9uKSByZXR1cm47XG5cdFx0Ly8gc2hvd1BvcG92ZXIoKSBoYXMgbm8gaW52b2tlciB0byBhbmNob3IgdG8sIHNvIHRoZSBhbmNob3IgaXMgbmFtZWQuXG5cdFx0dGVybS5zdHlsZS5hbmNob3JOYW1lID0gYC0tdGVybS0ke2luZGV4fWA7XG5cdFx0ZGVmaW5pdGlvbi5zdHlsZS5wb3NpdGlvbkFuY2hvciA9IGAtLXRlcm0tJHtpbmRleH1gO1xuXHRcdGxldCBvcGVuaW5nO1xuXHRcdGxldCBjbG9zaW5nO1xuXHRcdGxldCBwaW5uZWQgPSBmYWxzZTtcblx0XHRjb25zdCBpc09wZW4gPSAoKSA9PiBkZWZpbml0aW9uLm1hdGNoZXMoXCI6cG9wb3Zlci1vcGVuXCIpO1xuXHRcdGNvbnN0IGFybSA9ICgpID0+IHtcblx0XHRcdGNsZWFyVGltZW91dChjbG9zaW5nKTtcblx0XHRcdGlmICghaG92ZXJpbmcubWF0Y2hlcyB8fCBpc09wZW4oKSkgcmV0dXJuO1xuXHRcdFx0Y2xlYXJUaW1lb3V0KG9wZW5pbmcpO1xuXHRcdFx0b3BlbmluZyA9IHNldFRpbWVvdXQoKCkgPT4gZGVmaW5pdGlvbi5zaG93UG9wb3ZlcigpLCBPUEVOX0RFTEFZKTtcblx0XHR9O1xuXHRcdGNvbnN0IGxlYXZlID0gKCkgPT4ge1xuXHRcdFx0Y2xlYXJUaW1lb3V0KG9wZW5pbmcpO1xuXHRcdFx0aWYgKHBpbm5lZCB8fCAhaXNPcGVuKCkpIHJldHVybjtcblx0XHRcdGNsZWFyVGltZW91dChjbG9zaW5nKTtcblx0XHRcdGNsb3NpbmcgPSBzZXRUaW1lb3V0KCgpID0+IGRlZmluaXRpb24uaGlkZVBvcG92ZXIoKSwgQ0xPU0VfREVMQVkpO1xuXHRcdH07XG5cdFx0dGVybS5hZGRFdmVudExpc3RlbmVyKFwicG9pbnRlcmVudGVyXCIsIGFybSk7XG5cdFx0dGVybS5hZGRFdmVudExpc3RlbmVyKFwicG9pbnRlcmxlYXZlXCIsIGxlYXZlKTtcblx0XHRkZWZpbml0aW9uLmFkZEV2ZW50TGlzdGVuZXIoXCJwb2ludGVyZW50ZXJcIiwgKCkgPT4gY2xlYXJUaW1lb3V0KGNsb3NpbmcpKTtcblx0XHRkZWZpbml0aW9uLmFkZEV2ZW50TGlzdGVuZXIoXCJwb2ludGVybGVhdmVcIiwgbGVhdmUpO1xuXHRcdC8vIFRoZSBjbGljaydzIG93biB0b2dnbGUgcnVucyBhZnRlciB0aGlzIGhhbmRsZXI6IGFuIG9wZW4gZGVmaW5pdGlvbiBpcyBhYm91dCB0byBjbG9zZSwgYSBjbG9zZWQgb25lIHRvIG9wZW4uXG5cdFx0dGVybS5hZGRFdmVudExpc3RlbmVyKFwiY2xpY2tcIiwgKCkgPT4ge1xuXHRcdFx0Y2xlYXJUaW1lb3V0KG9wZW5pbmcpO1xuXHRcdFx0cGlubmVkID0gIWlzT3BlbigpO1xuXHRcdH0pO1xuXHRcdGRlZmluaXRpb24uYWRkRXZlbnRMaXN0ZW5lcihcInRvZ2dsZVwiLCAoZXZlbnQpID0+IHtcblx0XHRcdGlmIChldmVudC5uZXdTdGF0ZSA9PT0gXCJjbG9zZWRcIikgcGlubmVkID0gZmFsc2U7XG5cdFx0fSk7XG5cdH0pO1xufVxuXG4vKipcbiAqIERvd25sb2FkIHRoaXMgcGFnZSBhcyBvbmUgc2VsZi1jb250YWluZWQgSFRNTCBmaWxlLiBUaGUgYnVpbGQgYWxyZWFkeSBpbmxpbmVzIHRoZSBzdHlsZXMsIGZvbnRzIGFuZCBzY3JpcHRzLCBzbyB0aGlzIGRyb3BzIHRoZSBzaXRlIGNocm9tZSBhbmQgdGhlIHNjcmlwdHMgdGhhdCBsb2FkIGZyb20gdGhlIHNpdGUsIGFuZCBtYWtlcyB0aGUgcmVtYWluaW5nIGxpbmtzIGFic29sdXRlLlxuICovXG5hc3luYyBmdW5jdGlvbiBkb3dubG9hZFBhZ2UoKSB7XG5cdGNvbnN0IGRvYyA9IG5ldyBET01QYXJzZXIoKS5wYXJzZUZyb21TdHJpbmcoYXdhaXQgKGF3YWl0IGZldGNoKGxvY2F0aW9uLnBhdGhuYW1lKSkudGV4dCgpLCBcInRleHQvaHRtbFwiKTtcblx0ZG9jLnF1ZXJ5U2VsZWN0b3JBbGwoXCIjdG8tY29udGVudCwgYm9keSA+IGhlYWRlciwgYm9keSA+IGZvb3Rlciwgc2NyaXB0W3NyY11cIikuZm9yRWFjaCgoZWxlbWVudCkgPT4gZWxlbWVudC5yZW1vdmUoKSk7XG5cdGZvciAoY29uc3QgZWxlbWVudCBvZiBkb2MucXVlcnlTZWxlY3RvckFsbChcIltocmVmXSwgW3NyY11cIikpIHtcblx0XHRmb3IgKGNvbnN0IG5hbWUgb2YgW1wiaHJlZlwiLCBcInNyY1wiXSkge1xuXHRcdFx0Y29uc3QgdmFsdWUgPSBlbGVtZW50LmdldEF0dHJpYnV0ZShuYW1lKTtcblx0XHRcdGlmICh2YWx1ZSAmJiAhL14oPzojfFthLXpdW2EtejAtOSsuLV0qOikvaS50ZXN0KHZhbHVlKSkgZWxlbWVudC5zZXRBdHRyaWJ1dGUobmFtZSwgbmV3IFVSTCh2YWx1ZSwgbG9jYXRpb24uaHJlZikuaHJlZik7XG5cdFx0fVxuXHR9XG5cdGNvbnN0IGxpbmsgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KFwiYVwiKTtcblx0bGluay5ocmVmID0gVVJMLmNyZWF0ZU9iamVjdFVSTChuZXcgQmxvYihbYDwhZG9jdHlwZSBodG1sPlxcbiR7ZG9jLmRvY3VtZW50RWxlbWVudC5vdXRlckhUTUx9YF0sIHsgdHlwZTogXCJ0ZXh0L2h0bWxcIiB9KSk7XG5cdGxpbmsuZG93bmxvYWQgPSBgJHtsb2NhdGlvbi5wYXRobmFtZS5zcGxpdChcIi9cIikuZmlsdGVyKEJvb2xlYW4pLnBvcCgpfS5odG1sYDtcblx0bGluay5jbGljaygpO1xuXHRVUkwucmV2b2tlT2JqZWN0VVJMKGxpbmsuaHJlZik7XG59XG5cbi8qKlxuICogYD9lbWJlZGAgc2hvd3MgdGhlIHdvcmtzaGVldCB3aXRob3V0IHRoZSBzaXRlIGNocm9tZSAodGhlIHN0eWxlc2hlZXQgaGlkZXMgaXQpIGFuZCBhZGRzIGEgYnV0dG9uIHRoYXQgZG93bmxvYWRzIHRoZSBwYWdlIGFzIG9uZSBmaWxlIGZvciBhbiBMTVMuIFRoZSBmaWxlIGlzIG1hZGUgaW4gdGhlIGJyb3dzZXIsIHNvIHRoZXJlIGlzIG5vIGJ1aWxkIHN0ZXAuXG4gKi9cbmZ1bmN0aW9uIGluaXRFbWJlZCgpIHtcblx0aWYgKCFuZXcgVVJMU2VhcmNoUGFyYW1zKGxvY2F0aW9uLnNlYXJjaCkuaGFzKFwiZW1iZWRcIikpIHJldHVybjtcblx0ZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LmRhdGFzZXQuZW1iZWQgPSBcIlwiO1xuXHRjb25zdCBiYXIgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KFwicFwiKTtcblx0YmFyLmNsYXNzTmFtZSA9IFwiZW1iZWQtYmFyXCI7XG5cdGNvbnN0IGJ1dHRvbiA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJidXR0b25cIik7XG5cdGJ1dHRvbi50eXBlID0gXCJidXR0b25cIjtcblx0Y29uc3QgbGFiZWwgPSB0KFwid29ya3NoZWV0XCIsIFwiZW1iZWREb3dubG9hZFwiKTtcblx0YnV0dG9uLnRleHRDb250ZW50ID0gbGFiZWw7XG5cdGJ1dHRvbi5hZGRFdmVudExpc3RlbmVyKFwiY2xpY2tcIiwgYXN5bmMgKCkgPT4ge1xuXHRcdGJ1dHRvbi5kaXNhYmxlZCA9IHRydWU7XG5cdFx0YnV0dG9uLnRleHRDb250ZW50ID0gdChcIndvcmtzaGVldFwiLCBcImVtYmVkUHJlcGFyaW5nXCIpO1xuXHRcdHRyeSB7XG5cdFx0XHRhd2FpdCBkb3dubG9hZFBhZ2UoKTtcblx0XHRcdGJ1dHRvbi50ZXh0Q29udGVudCA9IGxhYmVsO1xuXHRcdH0gY2F0Y2gge1xuXHRcdFx0YnV0dG9uLnRleHRDb250ZW50ID0gdChcIndvcmtzaGVldFwiLCBcImVtYmVkRmFpbGVkXCIpO1xuXHRcdFx0c2V0VGltZW91dCgoKSA9PiAoYnV0dG9uLnRleHRDb250ZW50ID0gbGFiZWwpLCA0MDAwKTtcblx0XHR9XG5cdFx0YnV0dG9uLmRpc2FibGVkID0gZmFsc2U7XG5cdH0pO1xuXHRiYXIuYXBwZW5kKGJ1dHRvbiwgYCAke3QoXCJ3b3Jrc2hlZXRcIiwgXCJlbWJlZEhpbnRcIil9YCk7XG5cdGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoXCIjbWFpbi1jb250ZW50XCIpPy5wcmVwZW5kKGJhcik7XG59XG5cbi8qKiBXaGF0IGEga2luZCdzIHNjcmlwdCBnZXRzIHRvIHVzZTogdGhlIGdyYWRlcidzIHRvb2xzIGFuZCB0aGUgc2hhcmVkIGRyYWcgYW5kIGRyb3AuICovXG5jb25zdCBoZWxwZXJzID0geyBtYXJrLCBjaGVja2VkVmFsdWUsIG5vcm1hbGl6ZSwgbWFya1VzZWRXb3JkcywgZHJhZ0Ryb3AgfTtcblxuLyogT24gbG9hZCwgb25jZSBldmVyeSBraW5kJ3Mgc2NyaXB0IGhhcyByZWdpc3RlcmVkOiBsZXQgZWFjaCBraW5kIGVuaGFuY2UgaXRzIHF1ZXN0aW9ucywgcmVzdG9yZSBzYXZlZCBhbnN3ZXJzLCBzdGFydCB0aGUgcXVlc3Rpb24gbGlzdC4gKi9cbmZ1bmN0aW9uIGluaXQoKSB7XG5cdGZvciAoY29uc3QgcXVlc3Rpb24gb2YgZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbChcIi5xdWVzdGlvblwiKSkga2luZHMoKVtxdWVzdGlvbi5kYXRhc2V0LmtpbmRdPy5lbmhhbmNlPy4ocXVlc3Rpb24sIGhlbHBlcnMpO1xuXHRwcnVuZSgpO1xuXHRmb3IgKGNvbnN0IHJvb3Qgb2YgZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbChcIltkYXRhLXdvcmtzaGVldF1cIikpIHtcblx0XHRmb3IgKGNvbnN0IHF1ZXN0aW9uIG9mIHF1ZXN0aW9uc0luKHJvb3QsIFwiI3dvcmtzaGVldFwiKSkge1xuXHRcdFx0aWYgKCFpc0dyYWRhYmxlKHF1ZXN0aW9uKSkgc2V0U3RhdGUocXVlc3Rpb24sIFwic2VsZlwiKTtcblx0XHRcdGVsc2UgaWYgKCFxdWVzdGlvbi5kYXRhc2V0LnN0YXRlKSBzZXRTdGF0ZShxdWVzdGlvbiwgXCJ1bmF0dGVtcHRlZFwiKTtcblx0XHR9XG5cdFx0Y29uc3QgbmV3ZXN0ID0gcmVzdG9yZShyb290KTtcblx0XHRjb25zdCBub3RlID0gcm9vdC5xdWVyeVNlbGVjdG9yKFwiW2RhdGEtcmVzdG9yZS1ub3RlXVwiKTtcblx0XHRpZiAobmV3ZXN0ICYmIG5vdGUpIHtcblx0XHRcdGNvbnN0IHdoZW4gPSBuZXcgSW50bC5EYXRlVGltZUZvcm1hdChkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQubGFuZyB8fCBcImVuLVVTXCIsIHsgd2Vla2RheTogXCJzaG9ydFwiLCBob3VyOiBcIm51bWVyaWNcIiwgbWludXRlOiBcIjItZGlnaXRcIiB9KS5mb3JtYXQobmV3ZXN0KTtcblx0XHRcdG5vdGUudGV4dENvbnRlbnQgPSB0KFwid29ya3NoZWV0XCIsIFwicmVzdG9yZWRcIiwgeyB3aGVuIH0pO1xuXHRcdFx0bm90ZS5oaWRkZW4gPSBmYWxzZTtcblx0XHR9XG5cdFx0c3luY05hdihyb290KTtcblx0XHRpbml0UmVzdWx0c1RvZ2dsZShyb290KTtcblx0fVxuXHRpbml0VGVybXMoKTtcblx0aW5pdEVtYmVkKCk7XG59XG5cbmlmIChkb2N1bWVudC5yZWFkeVN0YXRlID09PSBcImxvYWRpbmdcIiB8fCBkb2N1bWVudC5yZWFkeVN0YXRlID09PSBcImludGVyYWN0aXZlXCIpIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoXCJET01Db250ZW50TG9hZGVkXCIsIGluaXQsIHsgb25jZTogdHJ1ZSB9KTtcbmVsc2UgaW5pdCgpO1xuIl0sCiAgIm1hcHBpbmdzIjogIjtBQVlBLElBQU0sRUFBRSxFQUFFLElBQUksT0FBTztBQUdyQixJQUFNLFlBQVksQ0FBQyxVQUNsQixNQUNFLFlBQVksRUFDWixXQUFXLFVBQVUsRUFBRSxFQUN2QixXQUFXLFlBQVksR0FBRyxFQUMxQixXQUFXLFFBQVEsR0FBRyxFQUN0QixLQUFLO0FBSVIsT0FBTyxXQUFXLEVBQUUsVUFBVTtBQUc5QixJQUFNLFNBQVMsQ0FBQyxZQUFZLFFBQVEsUUFBUSxrQkFBa0I7QUFNOUQsSUFBTSxjQUFjLENBQUMsTUFBTSxVQUFVO0FBRXBDLFFBQU0sU0FBUyxLQUFLLFFBQVEsS0FBSyxJQUFJLE9BQU8sS0FBSyxjQUFjLEtBQUs7QUFDcEUsU0FBTyxDQUFDLEdBQUksUUFBUSxpQkFBaUIsV0FBVyxLQUFLLENBQUMsQ0FBRTtBQUN6RDtBQUdBLElBQU0sZUFBZSxDQUFDLFVBQVUsU0FBUztBQUN4QyxRQUFNLFFBQVEsU0FBUyxjQUFjLGVBQWUsSUFBSSxZQUFZO0FBQ3BFLFNBQU8sUUFBUSxNQUFNLFFBQVE7QUFDOUI7QUFHQSxJQUFNLE9BQU8sQ0FBQyxTQUFTLFlBQVk7QUFDbEMsTUFBSSxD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
