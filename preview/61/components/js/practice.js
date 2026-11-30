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
    const link = document.createElement("a");
    link.href = `#q-${question.dataset.question}`;
    link.textContent = question.dataset.question;
    const label = document.createElement("span");
    label.textContent = t("worksheet", STATUS_KEY[status]);
    item.append(link, " ", label);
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
var toDataUri = (blob) => new Promise((resolve) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.readAsDataURL(blob);
});
async function inlineCss(url) {
  const css = await (await fetch(url)).text();
  const inlined = /* @__PURE__ */ new Map();
  await Promise.all([
    ...[...css.matchAll(/@import\s+["']([^"']+)["'];?/g)].map(async ([rule, file]) => inlined.set(rule, await inlineCss(new URL(file, url)))),
    ...[...css.matchAll(/url\((["']?)(?!data:|https?:|#)([^)"']+)\1\)/g)].map(async ([ref, , file]) => inlined.set(ref, `url(${await toDataUri(await (await fetch(new URL(file, url))).blob())})`))
  ]);
  return [...inlined].reduce((out, [from, to]) => out.replaceAll(from, () => to), css);
}
async function downloadPage() {
  const doc = new DOMParser().parseFromString(await (await fetch(location.pathname)).text(), "text/html");
  const footer = doc.querySelector("body > footer");
  footer?.querySelectorAll("script").forEach((script) => footer.before(script));
  doc.querySelectorAll("#to-content, body > header, body > footer").forEach((element) => element.remove());
  doc.querySelectorAll('link[rel="icon"], link[rel="preload"]').forEach((link2) => link2.remove());
  doc.querySelectorAll('script[src$="/email.js"], script[src$="/copy.js"], script[src$="/theme-panel.js"]').forEach((script) => script.remove());
  await Promise.all([
    ...[...doc.querySelectorAll('link[rel="stylesheet"]')].map(async (link2) => {
      const style = doc.createElement("style");
      if (link2.media) style.media = link2.media;
      style.textContent = await inlineCss(new URL(link2.getAttribute("href"), location.href));
      link2.replaceWith(style);
    }),
    ...[...doc.querySelectorAll("script[src]")].map(async (script) => {
      const inline = doc.createElement("script");
      inline.type = script.type;
      inline.textContent = (await (await fetch(new URL(script.getAttribute("src"), location.href))).text()).replaceAll("<\/script", "<\\/script");
      script.replaceWith(inline);
    })
  ]);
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiYXNzZXRzL3NjcmlwdHMvcHJhY3RpY2UuanMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbIi8qXG4gKiBHcmFkaW5nIGZvciBhIHByYWN0aWNlIHdvcmtzaGVldCBwYWdlIChzZWUgZG9jcy9jb21wb25lbnRzLm1kKS5cbiAqXG4gKiBQcm9ncmVzc2l2ZSBlbmhhbmNlbWVudDogdGhlIHBhZ2UgaXMgYSBjb21wbGV0ZSwgcHJpbnRhYmxlIHdvcmtzaGVldCB3aXRoXG4gKiB0aGUgc2NyaXB0IG9mZiBcdTIwMTQgZXZlcnkgY29udHJvbCBpcyBhIHJlYWwgaW5wdXQsIGFuZCB0aGUgYW5zd2VycyBzaXQgYmVoaW5kXG4gKiB0aGUgXCJTaG93IHRoZSBhbnN3ZXJcIiBkaXNjbG9zdXJlcy4gVGhpcyBmaWxlIG9ubHkgYWRkcyB0aGUgY2hlY2tpbmcuXG4gKlxuICogVGhlIGV4cGVjdGVkIGFuc3dlcnMgYXJlIHJlYWQgZnJvbSB0aGUgcmVuZGVyZWQgbWFya3VwIHJhdGhlciB0aGFuIGEgc2Vjb25kXG4gKiBjb3B5IG9mIHRoZSBkYXRhOiBlYWNoIHF1ZXN0aW9uJ3MgYGRhdGEtYW5zd2Vyc2AgYXR0cmlidXRlIGlzIHdyaXR0ZW4gYnkgdGhlXG4gKiB0ZW1wbGF0ZSBmcm9tIHRoZSBzYW1lIG9iamVjdCB0aGUgcXVlc3Rpb25zIGNvbWUgZnJvbS5cbiAqL1xuXG5jb25zdCB7IHQgfSA9IHdpbmRvdy5ja0NvcHk7XG5cbi8qKiBTdHJpcCB0aGUgZGVjb3JhdGlvbiBzdHVkZW50cyBtYXkgb3IgbWF5IG5vdCB0eXBlOiB0YWdzLCBwdW5jdHVhdGlvbiwgY2FzZS4gKi9cbmNvbnN0IG5vcm1hbGl6ZSA9ICh2YWx1ZSkgPT5cblx0dmFsdWVcblx0XHQudG9Mb3dlckNhc2UoKVxuXHRcdC5yZXBsYWNlQWxsKC9bPD4vXS9nLCBcIlwiKVxuXHRcdC5yZXBsYWNlQWxsKC9bXHUwMEI3LDt8XSsvZywgXCIgXCIpXG5cdFx0LnJlcGxhY2VBbGwoL1xccysvZywgXCIgXCIpXG5cdFx0LnRyaW0oKTtcblxuLyogZWxldmVudHkud29ya3NoZWV0cy5qcyBhbnN3ZXJzIGEgYnVpbHQgcGFnZSBmcm9tIGl0cyBvd24ga2V5IGFuZCBoYXMgdG9cbiAgIGNvbXBhcmUgdGhlIHdheSB0aGUgcGFnZSBkb2VzLiBPbmUgY29weSBvZiB0aGUgcnVsZSwgZXhlcmNpc2VkIGJ5IGJvdGguICovXG53aW5kb3cucHJhY3RpY2UgPSB7IG5vcm1hbGl6ZSB9O1xuXG4vKiogVGhlIHdvcmtzaGVldCBhIGNvbnRyb2wgb3IgcXVlc3Rpb24gYmVsb25ncyB0by4gKi9cbmNvbnN0IHJvb3RPZiA9IChlbGVtZW50KSA9PiBlbGVtZW50LmNsb3Nlc3QoXCJbZGF0YS13b3Jrc2hlZXRdXCIpO1xuXG4vKipcbiAqIEBwYXJhbSB7SFRNTEVsZW1lbnR9IHJvb3QgYSBgW2RhdGEtd29ya3NoZWV0XWAgZWxlbWVudFxuICogQHBhcmFtIHtzdHJpbmd9IHNjb3BlIGEgQ1NTIHNlbGVjdG9yIGZvciB0aGUgcmVnaW9uIHRvIGdyYWRlXG4gKi9cbmNvbnN0IHF1ZXN0aW9uc0luID0gKHJvb3QsIHNjb3BlKSA9PiB7XG5cdC8vIFRoZSB3aG9sZS13b3Jrc2hlZXQgc2NvcGUgbmFtZXMgdGhlIHJvb3QgaXRzZWxmLCB3aGljaCBxdWVyeVNlbGVjdG9yIG5ldmVyIHJldHVybnMuXG5cdGNvbnN0IHJlZ2lvbiA9IHJvb3QubWF0Y2hlcyhzY29wZSkgPyByb290IDogcm9vdC5xdWVyeVNlbGVjdG9yKHNjb3BlKTtcblx0cmV0dXJuIFsuLi4ocmVnaW9uPy5xdWVyeVNlbGVjdG9yQWxsKFwiLnF1ZXN0aW9uXCIpID8/IFtdKV07XG59O1xuXG4vKiogVGhlIGNoZWNrZWQgcmFkaW8gaW4gYSBncm91cCwgb3IgbnVsbC4gKi9cbmNvbnN0IGNoZWNrZWRWYWx1ZSA9IChxdWVzdGlvbiwgbmFtZSkgPT4ge1xuXHRjb25zdCBpbnB1dCA9IHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3IoYGlucHV0W25hbWU9XCIke25hbWV9XCJdOmNoZWNrZWRgKTtcblx0cmV0dXJuIGlucHV0ID8gaW5wdXQudmFsdWUgOiBudWxsO1xufTtcblxuLyoqIE1hcmsgYW4gZWxlbWVudCBmb3IgdGhlIGV5ZSBhcyB3ZWxsIGFzIHRoZSB0YWxseS4gKi9cbmNvbnN0IG1hcmsgPSAoZWxlbWVudCwgY29ycmVjdCkgPT4ge1xuXHRpZiAoIWVsZW1lbnQpIHJldHVybjtcblx0ZWxlbWVudC5kYXRhc2V0Lm1hcmsgPSBjb3JyZWN0ID8gXCJyaWdodFwiIDogXCJ3cm9uZ1wiO1xuXHRjb25zdCBrZXkgPSBlbGVtZW50LnF1ZXJ5U2VsZWN0b3IoXCIuYW5zd2VyLWtleVwiKTtcblx0aWYgKGtleSkga2V5LmhpZGRlbiA9IGNvcnJlY3Q7XG59O1xuXG5jb25zdCBjbGVhck1hcmtzID0gKHF1ZXN0aW9uKSA9PiB7XG5cdGZvciAoY29uc3QgbWFya2VkIG9mIHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCJbZGF0YS1tYXJrXVwiKSkgZGVsZXRlIG1hcmtlZC5kYXRhc2V0Lm1hcms7XG5cdGZvciAoY29uc3Qga2V5IG9mIHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCIuYW5zd2VyLWtleVwiKSkga2V5LmhpZGRlbiA9IHRydWU7XG59O1xuXG4vKipcbiAqIFF1ZXN0aW9uIGtpbmRzIHJlZ2lzdGVyIHRoZW1zZWx2ZXM6IGVhY2gga2luZCdzIGNvbXBvbmVudCBjYXJyaWVzIGEgc2NyaXB0IHRoYXQgc2V0c1xuICogYHdpbmRvdy5ja1ByYWN0aWNlLmtpbmRzW2tpbmRdID0geyBncmFkZShxdWVzdGlvbiwga2V5LCBpZCwgaGVscGVycyksIGVuaGFuY2U/KHF1ZXN0aW9uLCBoZWxwZXJzKSB9YC5cbiAqIFRoaXMgc2NyaXB0IHJlYWRzIHRoZSByZWdpc3RyeSB3aGVuIGl0IG5lZWRzIGl0IChhdCBhbiBldmVudCwgYW5kIG9uY2UgdGhlIHBhZ2UgaGFzIGxvYWRlZCksIHNvIGl0IGRvZXMgbm90IG1hdHRlciB3aGljaCBzY3JpcHQgbG9hZHMgZmlyc3QuXG4gKiBBIGtpbmQgd2l0aCBubyBgZ3JhZGVgLCBsaWtlIGBzZWxmY2hlY2tgLCBpcyBsZWZ0IHRvIHRoZSBzdHVkZW50LlxuICovXG5jb25zdCByZWdpc3RyeSA9ICh3aW5kb3cuY2tQcmFjdGljZSA/Pz0geyBraW5kczoge30gfSk7XG5jb25zdCBraW5kcyA9ICgpID0+IHJlZ2lzdHJ5LmtpbmRzO1xuXG4vKiAtLS0tIFN0YXR1cyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAqIHVuYXR0ZW1wdGVkIHwgYW5zd2VyZWQgfCByaWdodCB8IHdyb25nIHwgcGFydGlhbCB8IHNlbGYsIG9uIGBkYXRhLXN0YXRlYFxuICogb2YgdGhlIHF1ZXN0aW9uIGFuZCBvZiBpdHMgZW50cnkgaW4gdGhlIHF1ZXN0aW9uIGxpc3QuICovXG5cbmNvbnN0IFNUQVRVU19LRVkgPSB7XG5cdHVuYXR0ZW1wdGVkOiBcInN0YXR1c1VuYXR0ZW1wdGVkXCIsXG5cdGFuc3dlcmVkOiBcInN0YXR1c0Fuc3dlcmVkXCIsXG5cdHJpZ2h0OiBcInN0YXR1c1JpZ2h0XCIsXG5cdHdyb25nOiBcInN0YXR1c1dyb25nXCIsXG5cdHBhcnRpYWw6IFwic3RhdHVzUGFydGlhbFwiLFxuXHRzZWxmOiBcInN0YXR1c1NlbGZcIixcbn07XG5cbmNvbnN0IGlzR3JhZGFibGUgPSAocXVlc3Rpb24pID0+IHR5cGVvZiBraW5kcygpW3F1ZXN0aW9uLmRhdGFzZXQua2luZF0/LmdyYWRlID09PSBcImZ1bmN0aW9uXCI7XG5cbi8qKiBXaGV0aGVyIGFueSBwYXJ0IG9mIHRoZSBxdWVzdGlvbiBob2xkcyBhIHZhbHVlLiAqL1xuY29uc3QgaGFzVmFsdWUgPSAocXVlc3Rpb24pID0+XG5cdFsuLi5xdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiaW5wdXRbdHlwZT0ncmFkaW8nXVwiKV0uc29tZSgoaW5wdXQpID0+IGlucHV0LmNoZWNrZWQpIHx8XG5cdFsuLi5xdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiaW5wdXRbdHlwZT0ndGV4dCddLCBzZWxlY3RcIildLnNvbWUoKGNvbnRyb2wpID0+IGNvbnRyb2wudmFsdWUudHJpbSgpICE9PSBcIlwiKTtcblxuLyoqIEBwYXJhbSB7SFRNTEVsZW1lbnR9IHF1ZXN0aW9uIEBwYXJhbSB7c3RyaW5nfSBzdGF0ZSAqL1xuY29uc3Qgc2V0U3RhdGUgPSAocXVlc3Rpb24sIHN0YXRlKSA9PiB7XG5cdHF1ZXN0aW9uLmRhdGFzZXQuc3RhdGUgPSBzdGF0ZTtcbn07XG5cbi8qKiBSZW1vdmUgdGhlIGZlZWRiYWNrIGxpbmUsIG1hcmtzIGFuZCByZXZlYWxlZCByZWFzb25pbmcgb2YgYSBxdWVzdGlvbi4gKi9cbmZ1bmN0aW9uIGNsZWFyRmVlZGJhY2socXVlc3Rpb24pIHtcblx0Y2xlYXJNYXJrcyhxdWVzdGlvbik7XG5cdGNvbnN0IGZlZWRiYWNrID0gcXVlc3Rpb24ucXVlcnlTZWxlY3RvcihcIi5mZWVkYmFja1wiKTtcblx0ZmVlZGJhY2suaGlkZGVuID0gdHJ1ZTtcblx0ZmVlZGJhY2sudGV4dENvbnRlbnQgPSBcIlwiO1xuXHRxdWVzdGlvbi5xdWVyeVNlbGVjdG9yKFwiLndoeVwiKS5oaWRkZW4gPSB0cnVlO1xufVxuXG4vKipcbiAqIEdyYWRlIG9uZSBxdWVzdGlvbjogbWFyayBpdHMgY29udHJvbHMsIHdyaXRlIGl0cyBmZWVkYmFjayBsaW5lLCBzZXQgaXRzXG4gKiBzdGF0dXMuIFF1ZXN0aW9ucyB3aXRoIG5vIGdyYWRlciBhcmUgbGVmdCB0byB0aGUgc3R1ZGVudC5cbiAqIEBwYXJhbSB7SFRNTEVsZW1lbnR9IHF1ZXN0aW9uXG4gKiBAcmV0dXJucyB7XCJyaWdodFwifFwid3JvbmdcInxcInBhcnRpYWxcInxcInVuYXR0ZW1wdGVkXCJ8XCJzZWxmXCJ9XG4gKi9cbmZ1bmN0aW9uIGNoZWNrKHF1ZXN0aW9uKSB7XG5cdGlmICghaXNHcmFkYWJsZShxdWVzdGlvbikpIHtcblx0XHRjb25zdCByZXZlYWwgPSBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yKFwiW2RhdGEtcmV2ZWFsXVwiKTtcblx0XHRpZiAocmV2ZWFsKSByZXZlYWwub3BlbiA9IHRydWU7XG5cdFx0cmV0dXJuIFwic2VsZlwiO1xuXHR9XG5cdGNvbnN0IHsga2luZCwgcXVlc3Rpb246IGlkIH0gPSBxdWVzdGlvbi5kYXRhc2V0O1xuXHRjbGVhck1hcmtzKHF1ZXN0aW9uKTtcblx0Y29uc3QgeyBhbnN3ZXJlZCwgcmlnaHQsIHRvdGFsLCBibGFuayB9ID0ga2luZHMoKVtraW5kXS5ncmFkZShxdWVzdGlvbiwgSlNPTi5wYXJzZShxdWVzdGlvbi5kYXRhc2V0LmFuc3dlcnMgPz8gXCJ7fVwiKSwgaWQsIGhlbHBlcnMpO1xuXHRjb25zdCBmZWVkYmFjayA9IHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3IoXCIuZmVlZGJhY2tcIik7XG5cdGNvbnN0IHdoeSA9IHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3IoXCIud2h5XCIpO1xuXHRmZWVkYmFjay5oaWRkZW4gPSBmYWxzZTtcblxuXHRpZiAoIWFuc3dlcmVkKSB7XG5cdFx0c2V0U3RhdGUocXVlc3Rpb24sIFwidW5hdHRlbXB0ZWRcIik7XG5cdFx0ZmVlZGJhY2sudGV4dENvbnRlbnQgPSB0KFwid29ya3NoZWV0XCIsIFwiZmVlZGJhY2tVbmF0dGVtcHRlZFwiKTtcblx0XHR3aHkuaGlkZGVuID0gdHJ1ZTtcblx0XHRyZXR1cm4gXCJ1bmF0dGVtcHRlZFwiO1xuXHR9XG5cblx0Y29uc3Qgd3JvbmcgPSB0b3RhbCAtIHJpZ2h0IC0gYmxhbmsgPiAwO1xuXHRjb25zdCBzdGF0ZSA9IHJpZ2h0ID09PSB0b3RhbCA/IFwicmlnaHRcIiA6IHdyb25nID8gXCJ3cm9uZ1wiIDogXCJwYXJ0aWFsXCI7XG5cdHNldFN0YXRlKHF1ZXN0aW9uLCBzdGF0ZSk7XG5cdGZlZWRiYWNrLnRleHRDb250ZW50ID1cblx0XHRzdGF0ZSA9PT0gXCJyaWdodFwiXG5cdFx0XHQ/IHRvdGFsID4gMVxuXHRcdFx0XHQ/IHQoXCJ3b3Jrc2hlZXRcIiwgXCJmZWVkYmFja1JpZ2h0QWxsXCIsIHsgdG90YWwgfSlcblx0XHRcdFx0OiB0KFwid29ya3NoZWV0XCIsIFwiZmVlZGJhY2tSaWdodFwiKVxuXHRcdFx0OiB0KFwid29ya3NoZWV0XCIsIFwiZmVlZGJhY2tQYXJ0c1wiLCB7IHJpZ2h0LCB0b3RhbCB9KSArXG5cdFx0XHRcdChibGFuayA+IDAgPyB0KFwiY29tbW9uXCIsIFwic2VwXCIpICsgdChcIndvcmtzaGVldFwiLCBcImZlZWRiYWNrQmxhbmtcIiwgeyBjb3VudDogYmxhbmsgfSkgOiBcIlwiKTtcblx0d2h5LmhpZGRlbiA9IGZhbHNlO1xuXHRyZXR1cm4gc3RhdGU7XG59XG5cbi8qKiBDbGVhciBvbmUgcXVlc3Rpb24gYmFjayB0byB1bmF0dGVtcHRlZC4gKi9cbmZ1bmN0aW9uIHJlc2V0KHF1ZXN0aW9uKSB7XG5cdGNsZWFyRmVlZGJhY2socXVlc3Rpb24pO1xuXHRmb3IgKGNvbnN0IGlucHV0IG9mIHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCJpbnB1dFt0eXBlPSdyYWRpbyddXCIpKSBpbnB1dC5jaGVja2VkID0gZmFsc2U7XG5cdGZvciAoY29uc3QgaW5wdXQgb2YgcXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChcImlucHV0W3R5cGU9J3RleHQnXVwiKSkgaW5wdXQudmFsdWUgPSBcIlwiO1xuXHRmb3IgKGNvbnN0IHNlbGVjdCBvZiBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwic2VsZWN0XCIpKSBzZWxlY3QudmFsdWUgPSBcIlwiO1xuXHRmb3IgKGNvbnN0IHJvdyBvZiBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiW2RhdGEtZHJvcHBlZF0sIFtkYXRhLW92ZXJdXCIpKSB7XG5cdFx0ZGVsZXRlIHJvdy5kYXRhc2V0LmRyb3BwZWQ7XG5cdFx0ZGVsZXRlIHJvdy5kYXRhc2V0Lm92ZXI7XG5cdH1cblx0bWFya1VzZWRXb3JkcyhxdWVzdGlvbik7XG5cdGZvciAoY29uc3QgZGV0YWlscyBvZiBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiW2RhdGEtcmV2ZWFsXVwiKSkgZGV0YWlscy5vcGVuID0gZmFsc2U7XG5cdHNldFN0YXRlKHF1ZXN0aW9uLCBpc0dyYWRhYmxlKHF1ZXN0aW9uKSA/IFwidW5hdHRlbXB0ZWRcIiA6IFwic2VsZlwiKTtcbn1cblxuLyoqIE1pcnJvciBlYWNoIHF1ZXN0aW9uJ3Mgc3RhdHVzIG9udG8gaXRzIGVudHJ5IGluIHRoZSBxdWVzdGlvbiBsaXN0LiAqL1xuZnVuY3Rpb24gc3luY05hdihyb290KSB7XG5cdGZvciAoY29uc3QgcXVlc3Rpb24gb2YgcXVlc3Rpb25zSW4ocm9vdCwgXCIjd29ya3NoZWV0XCIpKSB7XG5cdFx0Y29uc3QgaXRlbSA9IHJvb3QucXVlcnlTZWxlY3RvcihgW2RhdGEtbmF2LWZvcj1cIiR7cXVlc3Rpb24uZGF0YXNldC5xdWVzdGlvbn1cIl1gKTtcblx0XHRpZiAoIWl0ZW0pIGNvbnRpbnVlO1xuXHRcdGNvbnN0IHN0YXRlID0gcXVlc3Rpb24uZGF0YXNldC5zdGF0ZSA/PyBcInVuYXR0ZW1wdGVkXCI7XG5cdFx0aXRlbS5kYXRhc2V0LnN0YXRlID0gc3RhdGU7XG5cdFx0Y29uc3Qgc3RhdHVzID0gaXRlbS5xdWVyeVNlbGVjdG9yKFwiLm5hdi1zdGF0dXNcIik7XG5cdFx0aWYgKHN0YXR1cykgc3RhdHVzLnRleHRDb250ZW50ID0gdChcIndvcmtzaGVldFwiLCBTVEFUVVNfS0VZW3N0YXRlXSk7XG5cdH1cbn1cblxuLyogLS0tLSBTYXZlZCBhbnN3ZXJzIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuICogbG9jYWxTdG9yYWdlLCBvbmUga2V5IHBlciBxdWVzdGlvbjogYGNrLXdzOnYxOjxzdG9yYWdlLWlkPjo8cXVlc3Rpb24taWQ+YC5cbiAqIEV2ZXJ5IGFjY2VzcyBpcyBpbiB0cnkvY2F0Y2g7IHdpdGggc3RvcmFnZSB1bmF2YWlsYWJsZSAoYSBwcml2YXRlIHdpbmRvdyxcbiAqIGEgZmlsZTovLyBjb3B5LCBhbiB1cGxvYWQgdG8gQnJpZ2h0c3BhY2UpIHRoZSBwYWdlIHdvcmtzIGFuZCBzYXZlcyBub3RoaW5nLiAqL1xuXG5jb25zdCBQUkVGSVggPSBcImNrLXdzOnYxOlwiO1xuXG4vKiogZGpiMiwgYmFzZSAzNjogZW5vdWdoIHRvIG5vdGljZSB0aGF0IGEgcXVlc3Rpb24ncyBrZXkgY2hhbmdlZC4gKi9cbmNvbnN0IGhhc2hPZiA9ICh0ZXh0KSA9PiB7XG5cdGxldCBoYXNoID0gNTM4MTtcblx0Zm9yIChjb25zdCBjaGFyIG9mIHRleHQpIGhhc2ggPSAoKGhhc2ggPDwgNSkgKyBoYXNoICsgY2hhci5jb2RlUG9pbnRBdCgwKSkgfCAwO1xuXHRyZXR1cm4gKGhhc2ggPj4+IDApLnRvU3RyaW5nKDM2KTtcbn07XG5cbmNvbnN0IHN0b3JhZ2VLZXkgPSAocm9vdCwgcXVlc3Rpb24pID0+IGAke1BSRUZJWH0ke3Jvb3QuZGF0YXNldC5zdG9yYWdlSWR9OiR7cXVlc3Rpb24uZGF0YXNldC5xdWVzdGlvbn1gO1xuXG5jb25zdCBzdG9yYWdlR2V0ID0gKGtleSkgPT4ge1xuXHR0cnkge1xuXHRcdHJldHVybiBsb2NhbFN0b3JhZ2UuZ2V0SXRlbShrZXkpO1xuXHR9IGNhdGNoIHtcblx0XHRyZXR1cm4gbnVsbDtcblx0fVxufTtcbmNvbnN0IHN0b3JhZ2VTZXQgPSAoa2V5LCB2YWx1ZSkgPT4ge1xuXHR0cnkge1xuXHRcdGxvY2FsU3RvcmFnZS5zZXRJdGVtKGtleSwgdmFsdWUpO1xuXHR9IGNhdGNoIHtcblx0XHQvLyBTdG9yYWdlIGlzIHVuYXZhaWxhYmxlIG9yIGZ1bGw6IG5vdGhpbmcgaXMgc2F2ZWQuXG5cdH1cbn07XG5jb25zdCBzdG9yYWdlUmVtb3ZlID0gKGtleSkgPT4ge1xuXHR0cnkge1xuXHRcdGxvY2FsU3RvcmFnZS5yZW1vdmVJdGVtKGtleSk7XG5cdH0gY2F0Y2gge1xuXHRcdC8vIE5vdGhpbmcgdG8gcmVtb3ZlLlxuXHR9XG59O1xuXG4vKiogVGhlIHF1ZXN0aW9uJ3MgY3VycmVudCBhbnN3ZXJzOiByYWRpb3MgYnkgYG5hbWVgLCBzZWxlY3RzIGFuZCB0ZXh0cyBieSBibGFuay4gKi9cbmZ1bmN0aW9uIGNvbGxlY3QocXVlc3Rpb24pIHtcblx0Y29uc3QgYW5zd2VycyA9IHt9O1xuXHRmb3IgKGNvbnN0IGlucHV0IG9mIHF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCJpbnB1dFt0eXBlPSdyYWRpbyddOmNoZWNrZWRcIikpIGFuc3dlcnNbaW5wdXQubmFtZV0gPSBpbnB1dC52YWx1ZTtcblx0Zm9yIChjb25zdCBbdGFnLCBzZWxlY3Rvcl0gb2YgW1xuXHRcdFtcInNlbGVjdFwiLCBcInNlbGVjdFwiXSxcblx0XHRbXCJ0ZXh0XCIsIFwiaW5wdXRbdHlwZT0ndGV4dCddXCJdLFxuXHRdKSB7XG5cdFx0Zm9yIChjb25zdCBbaW5kZXgsIGNvbnRyb2xdIG9mIFsuLi5xdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKHNlbGVjdG9yKV0uZW50cmllcygpKSB7XG5cdFx0XHRpZiAoY29udHJvbC52YWx1ZS50cmltKCkgIT09IFwiXCIpIGFuc3dlcnNbYCR7dGFnfToke2NvbnRyb2wuZGF0YXNldC5ibGFuayA/PyBpbmRleH1gXSA9IGNvbnRyb2wudmFsdWU7XG5cdFx0fVxuXHR9XG5cdHJldHVybiBhbnN3ZXJzO1xufVxuXG4vKiogUHV0IHNhdmVkIGFuc3dlcnMgYmFjayBpbnRvIHRoZSBxdWVzdGlvbidzIGNvbnRyb2xzLiAqL1xuZnVuY3Rpb24gYXBwbHkocXVlc3Rpb24sIGFuc3dlcnMpIHtcblx0Zm9yIChjb25zdCBba2V5LCB2YWx1ZV0gb2YgT2JqZWN0LmVudHJpZXMoYW5zd2VycykpIHtcblx0XHRjb25zdCBbdGFnLCBibGFua10gPSBrZXkuc3BsaXQoXCI6XCIpO1xuXHRcdGlmIChibGFuayA9PT0gdW5kZWZpbmVkKSB7XG5cdFx0XHRjb25zdCBpbnB1dCA9IFsuLi5xdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiaW5wdXRbdHlwZT0ncmFkaW8nXVwiKV0uZmluZCgoaXRlbSkgPT4gaXRlbS5uYW1lID09PSBrZXkgJiYgaXRlbS52YWx1ZSA9PT0gdmFsdWUpO1xuXHRcdFx0aWYgKGlucHV0KSBpbnB1dC5jaGVja2VkID0gdHJ1ZTtcblx0XHRcdGNvbnRpbnVlO1xuXHRcdH1cblx0XHRjb25zdCBzZWxlY3RvciA9IHRhZyA9PT0gXCJzZWxlY3RcIiA/IFwic2VsZWN0XCIgOiBcImlucHV0W3R5cGU9J3RleHQnXVwiO1xuXHRcdGNvbnN0IGNvbnRyb2xzID0gWy4uLnF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoc2VsZWN0b3IpXTtcblx0XHRjb25zdCBjb250cm9sID0gY29udHJvbHMuZmluZCgoaXRlbSkgPT4gaXRlbS5kYXRhc2V0LmJsYW5rID09PSBibGFuaykgPz8gY29udHJvbHNbTnVtYmVyKGJsYW5rKV07XG5cdFx0aWYgKGNvbnRyb2wpIGNvbnRyb2wudmFsdWUgPSB2YWx1ZTtcblx0fVxuXHRtYXJrVXNlZFdvcmRzKHF1ZXN0aW9uKTtcbn1cblxuLyoqIFNhdmUgYSBxdWVzdGlvbiwgb3IgZHJvcCBpdHMga2V5IHdoZW4gaXQgaXMgZW1wdHkuICovXG5mdW5jdGlvbiBzYXZlKHJvb3QsIHF1ZXN0aW9uLCBjaGVja2VkID0gZmFsc2UpIHtcblx0Y29uc3QgYW5zd2VycyA9IGNvbGxlY3QocXVlc3Rpb24pO1xuXHRjb25zdCBrZXkgPSBzdG9yYWdlS2V5KHJvb3QsIHF1ZXN0aW9uKTtcblx0aWYgKCFPYmplY3Qua2V5cyhhbnN3ZXJzKS5sZW5ndGgpIHJldHVybiBzdG9yYWdlUmVtb3ZlKGtleSk7XG5cdHN0b3JhZ2VTZXQoa2V5LCBKU09OLnN0cmluZ2lmeSh7IHY6IDEsIGg6IGhhc2hPZihxdWVzdGlvbi5kYXRhc2V0LmFuc3dlcnMgPz8gXCJcIiksIHQ6IERhdGUubm93KCksIGNoZWNrZWQsIGE6IGFuc3dlcnMgfSkpO1xufVxuXG4vKiogUmVzdG9yZSBhIHdvcmtzaGVldCdzIHNhdmVkIGFuc3dlcnMuIEByZXR1cm5zIHtudW1iZXJ9IHRoZSBuZXdlc3Qgc2F2ZSB0aW1lLCBvciAwICovXG5mdW5jdGlvbiByZXN0b3JlKHJvb3QpIHtcblx0bGV0IG5ld2VzdCA9IDA7XG5cdGZvciAoY29uc3QgcXVlc3Rpb24gb2YgcXVlc3Rpb25zSW4ocm9vdCwgXCIjd29ya3NoZWV0XCIpKSB7XG5cdFx0aWYgKCFpc0dyYWRhYmxlKHF1ZXN0aW9uKSkgY29udGludWU7XG5cdFx0Y29uc3Qga2V5ID0gc3RvcmFnZUtleShyb290LCBxdWVzdGlvbik7XG5cdFx0Y29uc3QgcmF3ID0gc3RvcmFnZUdldChrZXkpO1xuXHRcdGlmIChyYXcgPT09IG51bGwpIGNvbnRpbnVlO1xuXHRcdGxldCBzYXZlZDtcblx0XHR0cnkge1xuXHRcdFx0c2F2ZWQgPSBKU09OLnBhcnNlKHJhdyk7XG5cdFx0fSBjYXRjaCB7XG5cdFx0XHRzYXZlZCA9IG51bGw7XG5cdFx0fVxuXHRcdGlmIChzYXZlZD8udiAhPT0gMSB8fCBzYXZlZC5oICE9PSBoYXNoT2YocXVlc3Rpb24uZGF0YXNldC5hbnN3ZXJzID8/IFwiXCIpIHx8IHR5cGVvZiBzYXZlZC5hICE9PSBcIm9iamVjdFwiKSB7XG5cdFx0XHRzdG9yYWdlUmVtb3ZlKGtleSk7XG5cdFx0XHRjb250aW51ZTtcblx0XHR9XG5cdFx0YXBwbHkocXVlc3Rpb24sIHNhdmVkLmEpO1xuXHRcdG5ld2VzdCA9IE1hdGgubWF4KG5ld2VzdCwgc2F2ZWQudCA/PyAwKTtcblx0XHRpZiAoc2F2ZWQuY2hlY2tlZCkgY2hlY2socXVlc3Rpb24pO1xuXHRcdGVsc2Ugc2V0U3RhdGUocXVlc3Rpb24sIGhhc1ZhbHVlKHF1ZXN0aW9uKSA/IFwiYW5zd2VyZWRcIiA6IFwidW5hdHRlbXB0ZWRcIik7XG5cdH1cblx0cmV0dXJuIG5ld2VzdDtcbn1cblxuLyoqIE9sZC1zaGFwZSBrZXlzIGFyZSBpZ25vcmVkIGFuZCBwcnVuZWQuICovXG5mdW5jdGlvbiBwcnVuZSgpIHtcblx0dHJ5IHtcblx0XHRmb3IgKGNvbnN0IGtleSBvZiBPYmplY3Qua2V5cyhsb2NhbFN0b3JhZ2UpKSB7XG5cdFx0XHRpZiAoa2V5LnN0YXJ0c1dpdGgoXCJjay13czpcIikgJiYgIWtleS5zdGFydHNXaXRoKFBSRUZJWCkpIGxvY2FsU3RvcmFnZS5yZW1vdmVJdGVtKGtleSk7XG5cdFx0fVxuXHR9IGNhdGNoIHtcblx0XHQvLyBObyBzdG9yYWdlLCBub3RoaW5nIHRvIHBydW5lLlxuXHR9XG59XG5cbi8qIC0tLS0gU2NvcmVzIGFuZCBzdW1tYXJ5IC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tICovXG5cbmNvbnN0IHRhbGx5Rm9yID0gKHJvb3QsIHNjb3BlKSA9PiByb290LnF1ZXJ5U2VsZWN0b3IoYFtkYXRhLXRhbGx5PVwiJHtzY29wZX1cIl1gKTtcblxuLyoqIEBwYXJhbSB7SFRNTEVsZW1lbnRbXX0gcXVlc3Rpb25zICovXG5mdW5jdGlvbiBjb3VudHMocXVlc3Rpb25zKSB7XG5cdGNvbnN0IGZvdW5kID0geyByaWdodDogMCwgd3Jvbmc6IDAsIHBhcnRpYWw6IDAsIHVuYXR0ZW1wdGVkOiAwLCBzZWxmOiAwLCB0b3RhbDogMCB9O1xuXHRmb3IgKGNvbnN0IHF1ZXN0aW9uIG9mIHF1ZXN0aW9ucykge1xuXHRcdGlmICghaXNHcmFkYWJsZShxdWVzdGlvbikpIHtcblx0XHRcdGZvdW5kLnNlbGYgKz0gMTtcblx0XHRcdGNvbnRpbnVlO1xuXHRcdH1cblx0XHRmb3VuZC50b3RhbCArPSAxO1xuXHRcdGNvbnN0IHN0YXRlID0gcXVlc3Rpb24uZGF0YXNldC5zdGF0ZTtcblx0XHRpZiAoc3RhdGUgaW4gZm91bmQpIGZvdW5kW3N0YXRlXSArPSAxO1xuXHRcdGVsc2UgZm91bmQudW5hdHRlbXB0ZWQgKz0gMTtcblx0fVxuXHRyZXR1cm4gZm91bmQ7XG59XG5cbi8qKiBgMiBvZiAyMyBjb3JyZWN0IFx1MDBCNyAxIHRvIHRyeSBhZ2FpbiBcdTAwQjcgMjAgdW5hdHRlbXB0ZWRgICovXG5mdW5jdGlvbiB0YWxseVRleHQoZm91bmQpIHtcblx0Y29uc3QgcGFydHMgPSBbdChcIndvcmtzaGVldFwiLCBcInRhbGx5Q29ycmVjdFwiLCB7IHJpZ2h0OiBmb3VuZC5yaWdodCwgdG90YWw6IGZvdW5kLnRvdGFsIH0pXTtcblx0aWYgKGZvdW5kLndyb25nKSBwYXJ0cy5wdXNoKHQoXCJ3b3Jrc2hlZXRcIiwgXCJ0YWxseVdyb25nXCIsIHsgY291bnQ6IGZvdW5kLndyb25nIH0pKTtcblx0aWYgKGZvdW5kLnBhcnRpYWwpIHBhcnRzLnB1c2godChcIndvcmtzaGVldFwiLCBcInRhbGx5UGFydGlhbFwiLCB7IGNvdW50OiBmb3VuZC5wYXJ0aWFsIH0pKTtcblx0aWYgKGZvdW5kLnVuYXR0ZW1wdGVkKSBwYXJ0cy5wdXNoKHQoXCJ3b3Jrc2hlZXRcIiwgXCJ0YWxseVVuYXR0ZW1wdGVkXCIsIHsgY291bnQ6IGZvdW5kLnVuYXR0ZW1wdGVkIH0pKTtcblx0aWYgKGZvdW5kLnNlbGYpIHBhcnRzLnB1c2godChcIndvcmtzaGVldFwiLCBcInRhbGx5U2VsZlwiLCB7IGNvdW50OiBmb3VuZC5zZWxmIH0pKTtcblx0cmV0dXJuIHBhcnRzLmpvaW4odChcImNvbW1vblwiLCBcInNlcFwiKSk7XG59XG5cbi8qKiBSZXBsYWNlIHRoZSBwYW5lbCdzIFwiQnkgdG9waWNcIiBsaXN0OiBlYWNoIHNlY3Rpb24ncyBjb3JyZWN0IGNvdW50LCBsaW5rZWQgdG8gdGhlIHNlY3Rpb24uICovXG5mdW5jdGlvbiB0b3BpY1N1bW1hcnkocm9vdCwgcGFuZWwsIGJlZm9yZSkge1xuXHRwYW5lbC5xdWVyeVNlbGVjdG9yKFwiW2RhdGEtdG9waWMtc3VtbWFyeV1cIik/LnJlbW92ZSgpO1xuXHRjb25zdCByb3dzID0gWy4uLnJvb3QucXVlcnlTZWxlY3RvckFsbChcIi5wcmFjdGljZS1zZWN0aW9uXCIpXS5tYXAoKHNlY3Rpb24pID0+IHtcblx0XHRjb25zdCBncmFkZWQgPSBbLi4uc2VjdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiLnF1ZXN0aW9uXCIpXS5maWx0ZXIoaXNHcmFkYWJsZSk7XG5cdFx0Y29uc3Qgcm93ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudChcInBcIik7XG5cdFx0Y29uc3QgbGluayA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJhXCIpO1xuXHRcdGxpbmsuaHJlZiA9IGAjJHtzZWN0aW9uLmlkfWA7XG5cdFx0bGluay50ZXh0Q29udGVudCA9IHNlY3Rpb24ucXVlcnlTZWxlY3RvcihcImgyIHNwYW46bGFzdC1jaGlsZFwiKT8udGV4dENvbnRlbnQgPz8gc2VjdGlvbi5pZDtcblx0XHRjb25zdCByaWdodCA9IGdyYWRlZC5maWx0ZXIoKHF1ZXN0aW9uKSA9PiBxdWVzdGlvbi5kYXRhc2V0LnN0YXRlID09PSBcInJpZ2h0XCIpLmxlbmd0aDtcblx0XHRyb3cuYXBwZW5kKGxpbmssIFwiIFwiLCB0KFwid29ya3NoZWV0XCIsIFwidG9waWNTY29yZVwiLCB7IHJpZ2h0LCB0b3RhbDogZ3JhZGVkLmxlbmd0aCB9KSk7XG5cdFx0cmV0dXJuIHJvdztcblx0fSk7XG5cdGlmIChyb3dzLmxlbmd0aCA8IDIpIHJldHVybjtcblx0Y29uc3Qgd3JhcCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJkaXZcIik7XG5cdHdyYXAuZGF0YXNldC50b3BpY1N1bW1hcnkgPSBcIlwiO1xuXHR3cmFwLmNsYXNzTmFtZSA9IFwidG9waWMtc3VtbWFyeVwiO1xuXHRjb25zdCBoZWFkaW5nID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudChcImgzXCIpO1xuXHRoZWFkaW5nLnRleHRDb250ZW50ID0gdChcIndvcmtzaGVldFwiLCBcInJlc3VsdHNCeVRvcGljXCIpO1xuXHR3cmFwLmFwcGVuZChoZWFkaW5nLCAuLi5yb3dzKTtcblx0YmVmb3JlLmJlZm9yZSh3cmFwKTtcbn1cblxuLyoqIEZpbGwgYW5kIHNob3cgdGhlIHJlc3VsdHMgcGFuZWwgd2l0aCBldmVyeSBxdWVzdGlvbi4gKi9cbmZ1bmN0aW9uIHN1bW1hcml6ZShyb290LCBmb3VuZCwgcXVlc3Rpb25zKSB7XG5cdGNvbnN0IHBhbmVsID0gcm9vdC5xdWVyeVNlbGVjdG9yKFwiW2RhdGEtc3VtbWFyeV1cIik7XG5cdGlmICghcGFuZWwpIHJldHVybjtcblx0cGFuZWwucXVlcnlTZWxlY3RvcihcIltkYXRhLXNjb3JlXVwiKS50ZXh0Q29udGVudCA9IFN0cmluZyhmb3VuZC5yaWdodCk7XG5cdHBhbmVsLnF1ZXJ5U2VsZWN0b3IoXCJbZGF0YS1zY29yZS1vZl1cIikudGV4dENvbnRlbnQgPSB0KFwid29ya3NoZWV0XCIsIFwic2NvcmVPZlwiLCB7IHRvdGFsOiBmb3VuZC50b3RhbCB9KTtcblx0Y29uc3QgbGlzdCA9IHBhbmVsLnF1ZXJ5U2VsZWN0b3IoXCJbZGF0YS1zdW1tYXJ5LWxpc3RdXCIpO1xuXHRsaXN0LnJlcGxhY2VDaGlsZHJlbigpO1xuXHR0b3BpY1N1bW1hcnkocm9vdCwgcGFuZWwsIGxpc3QpO1xuXHRmb3IgKGNvbnN0IHF1ZXN0aW9uIG9mIHF1ZXN0aW9ucykge1xuXHRcdGNvbnN0IHN0YXR1cyA9IGlzR3JhZGFibGUocXVlc3Rpb24pID8gKHF1ZXN0aW9uLmRhdGFzZXQuc3RhdGUgPz8gXCJ1bmF0dGVtcHRlZFwiKSA6IFwic2VsZlwiO1xuXHRcdGNvbnN0IGl0ZW0gPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KFwibGlcIik7XG5cdFx0aXRlbS5kYXRhc2V0LnN0YXR1cyA9IHN0YXR1cztcblx0XHRjb25zdCBsaW5rID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudChcImFcIik7XG5cdFx0bGluay5ocmVmID0gYCNxLSR7cXVlc3Rpb24uZGF0YXNldC5xdWVzdGlvbn1gO1xuXHRcdGxpbmsudGV4dENvbnRlbnQgPSBxdWVzdGlvbi5kYXRhc2V0LnF1ZXN0aW9uO1xuXHRcdGNvbnN0IGxhYmVsID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudChcInNwYW5cIik7XG5cdFx0bGFiZWwudGV4dENvbnRlbnQgPSB0KFwid29ya3NoZWV0XCIsIFNUQVRVU19LRVlbc3RhdHVzXSk7XG5cdFx0aXRlbS5hcHBlbmQobGluaywgXCIgXCIsIGxhYmVsKTtcblx0XHRsaXN0LmFwcGVuZChpdGVtKTtcblx0fVxuXHRwYW5lbC5xdWVyeVNlbGVjdG9yKFwiW2RhdGEtcmV0cnldXCIpLmhpZGRlbiA9ICEoZm91bmQud3JvbmcgfHwgZm91bmQucGFydGlhbCB8fCBmb3VuZC51bmF0dGVtcHRlZCk7XG5cdHBhbmVsLmhpZGRlbiA9IGZhbHNlO1xuXHRjb25zdCBoZWFkaW5nID0gcGFuZWwucXVlcnlTZWxlY3RvcihcImgyXCIpO1xuXHRoZWFkaW5nLnRhYkluZGV4ID0gLTE7XG5cdGhlYWRpbmcuZm9jdXMoKTtcbn1cblxuY29uc3QgaGlkZVN1bW1hcnkgPSAocm9vdCkgPT4ge1xuXHRjb25zdCBwYW5lbCA9IHJvb3QucXVlcnlTZWxlY3RvcihcIltkYXRhLXN1bW1hcnldXCIpO1xuXHRpZiAocGFuZWwpIHBhbmVsLmhpZGRlbiA9IHRydWU7XG59O1xuXG5jb25zdCBwcmVmZXJzUmVkdWNlZE1vdGlvbiA9ICgpID0+IHdpbmRvdy5tYXRjaE1lZGlhKFwiKHByZWZlcnMtcmVkdWNlZC1tb3Rpb246IHJlZHVjZSlcIikubWF0Y2hlcztcblxuZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcihcImNsaWNrXCIsIChldmVudCkgPT4ge1xuXHRjb25zdCBjaGVja0J1dHRvbiA9IGV2ZW50LnRhcmdldC5jbG9zZXN0KFwiW2RhdGEtY2hlY2tdXCIpO1xuXHRpZiAoY2hlY2tCdXR0b24pIHtcblx0XHRjb25zdCByb290ID0gcm9vdE9mKGNoZWNrQnV0dG9uKTtcblx0XHRjb25zdCBzY29wZSA9IGNoZWNrQnV0dG9uLmRhdGFzZXQuY2hlY2s7XG5cdFx0Y29uc3QgcmVzdWx0c1BhbmVsID0gcm9vdC5xdWVyeVNlbGVjdG9yKFwiW2RhdGEtc3VtbWFyeV1cIik7XG5cdFx0aWYgKHNjb3BlID09PSBcIiN3b3Jrc2hlZXRcIiAmJiByZXN1bHRzUGFuZWwgJiYgIXJlc3VsdHNQYW5lbC5oaWRkZW4pIHtcblx0XHRcdHJlc3VsdHNQYW5lbC5oaWRkZW4gPSB0cnVlO1xuXHRcdFx0cmV0dXJuO1xuXHRcdH1cblx0XHRjb25zdCBxdWVzdGlvbnMgPSBxdWVzdGlvbnNJbihyb290LCBzY29wZSk7XG5cdFx0Zm9yIChjb25zdCBxdWVzdGlvbiBvZiBxdWVzdGlvbnMpIHtcblx0XHRcdGNoZWNrKHF1ZXN0aW9uKTtcblx0XHRcdGlmIChpc0dyYWRhYmxlKHF1ZXN0aW9uKSkgc2F2ZShyb290LCBxdWVzdGlvbiwgdHJ1ZSk7XG5cdFx0fVxuXHRcdGNvbnN0IGZvdW5kID0gY291bnRzKHF1ZXN0aW9ucyk7XG5cdFx0Y29uc3QgdGFsbHkgPSB0YWxseUZvcihyb290LCBzY29wZSk7XG5cdFx0aWYgKHRhbGx5KSB0YWxseS50ZXh0Q29udGVudCA9IHRhbGx5VGV4dChmb3VuZCk7XG5cdFx0aWYgKHNjb3BlID09PSBcIiN3b3Jrc2hlZXRcIikgc3VtbWFyaXplKHJvb3QsIGZvdW5kLCBxdWVzdGlvbnMpO1xuXHRcdHN5bmNOYXYocm9vdCk7XG5cdFx0cmV0dXJuO1xuXHR9XG5cblx0Y29uc3Qgb25lQnV0dG9uID0gZXZlbnQudGFyZ2V0LmNsb3Nlc3QoXCJbZGF0YS1jaGVjay1vbmVdXCIpO1xuXHRpZiAob25lQnV0dG9uKSB7XG5cdFx0Y29uc3Qgcm9vdCA9IHJvb3RPZihvbmVCdXR0b24pO1xuXHRcdGNvbnN0IHF1ZXN0aW9uID0gb25lQnV0dG9uLmNsb3Nlc3QoXCIucXVlc3Rpb25cIik7XG5cdFx0Y2hlY2socXVlc3Rpb24pO1xuXHRcdGlmIChpc0dyYWRhYmxlKHF1ZXN0aW9uKSkgc2F2ZShyb290LCBxdWVzdGlvbiwgdHJ1ZSk7XG5cdFx0c3luY05hdihyb290KTtcblx0XHRyZXR1cm47XG5cdH1cblxuXHRjb25zdCByZXRyeUJ1dHRvbiA9IGV2ZW50LnRhcmdldC5jbG9zZXN0KFwiW2RhdGEtcmV0cnldXCIpO1xuXHRpZiAocmV0cnlCdXR0b24pIHtcblx0XHRjb25zdCByb290ID0gcm9vdE9mKHJldHJ5QnV0dG9uKTtcblx0XHRjb25zdCBxdWVzdGlvbnMgPSBxdWVzdGlvbnNJbihyb290LCByZXRyeUJ1dHRvbi5kYXRhc2V0LnJldHJ5KTtcblx0XHRjb25zdCBmb3VuZCA9IGNvdW50cyhxdWVzdGlvbnMpO1xuXHRcdGZvciAoY29uc3QgcXVlc3Rpb24gb2YgcXVlc3Rpb25zKSB7XG5cdFx0XHRpZiAocXVlc3Rpb24uZGF0YXNldC5zdGF0ZSAhPT0gXCJ3cm9uZ1wiICYmIHF1ZXN0aW9uLmRhdGFzZXQuc3RhdGUgIT09IFwicGFydGlhbFwiKSBjb250aW51ZTtcblx0XHRcdHJlc2V0KHF1ZXN0aW9uKTtcblx0XHRcdHN0b3JhZ2VSZW1vdmUoc3RvcmFnZUtleShyb290LCBxdWVzdGlvbikpO1xuXHRcdH1cblx0XHRoaWRlU3VtbWFyeShyb290KTtcblx0XHRjb25zdCB0YWxseSA9IHRhbGx5Rm9yKHJvb3QsIHJldHJ5QnV0dG9uLmRhdGFzZXQucmV0cnkpO1xuXHRcdGlmICh0YWxseSkgdGFsbHkudGV4dENvbnRlbnQgPSB0KFwid29ya3NoZWV0XCIsIFwicmV0cnlDb3VudFwiLCB7IGNvdW50OiBmb3VuZC53cm9uZyArIGZvdW5kLnBhcnRpYWwgKyBmb3VuZC51bmF0dGVtcHRlZCB9KTtcblx0XHRzeW5jTmF2KHJvb3QpO1xuXHRcdGNvbnN0IGZpcnN0ID0gcXVlc3Rpb25zLmZpbmQoKHF1ZXN0aW9uKSA9PiBpc0dyYWRhYmxlKHF1ZXN0aW9uKSAmJiBxdWVzdGlvbi5kYXRhc2V0LnN0YXRlICE9PSBcInJpZ2h0XCIpO1xuXHRcdGNvbnN0IGNvbnRyb2wgPSBmaXJzdD8ucXVlcnlTZWxlY3RvcihcImlucHV0LCBzZWxlY3QsIHRleHRhcmVhXCIpO1xuXHRcdGlmIChjb250cm9sKSB7XG5cdFx0XHRjb250cm9sLmZvY3VzKCk7XG5cdFx0XHRjb250cm9sLnNjcm9sbEludG9WaWV3KHsgYmxvY2s6IFwiY2VudGVyXCIsIGJlaGF2aW9yOiBwcmVmZXJzUmVkdWNlZE1vdGlvbigpID8gXCJhdXRvXCIgOiBcInNtb290aFwiIH0pO1xuXHRcdH1cblx0XHRyZXR1cm47XG5cdH1cblxuXHRjb25zdCByZXNldEJ1dHRvbiA9IGV2ZW50LnRhcmdldC5jbG9zZXN0KFwiW2RhdGEtcmVzZXRdXCIpO1xuXHRpZiAocmVzZXRCdXR0b24pIHtcblx0XHRpZiAoIXdpbmRvdy5jb25maXJtKHJlc2V0QnV0dG9uLmRhdGFzZXQuY29uZmlybSkpIHJldHVybjtcblx0XHRjb25zdCByb290ID0gcm9vdE9mKHJlc2V0QnV0dG9uKTtcblx0XHRjb25zdCBzY29wZSA9IHJlc2V0QnV0dG9uLmRhdGFzZXQucmVzZXQ7XG5cdFx0Zm9yIChjb25zdCBxdWVzdGlvbiBvZiBxdWVzdGlvbnNJbihyb290LCBzY29wZSkpIHtcblx0XHRcdHJlc2V0KHF1ZXN0aW9uKTtcblx0XHRcdHN0b3JhZ2VSZW1vdmUoc3RvcmFnZUtleShyb290LCBxdWVzdGlvbikpO1xuXHRcdH1cblx0XHRjb25zdCB0YWxseSA9IHRhbGx5Rm9yKHJvb3QsIHNjb3BlKTtcblx0XHRpZiAodGFsbHkpIHRhbGx5LnRleHRDb250ZW50ID0gXCJcIjtcblx0XHRoaWRlU3VtbWFyeShyb290KTtcblx0XHRpZiAoc2NvcGUgPT09IFwiI3dvcmtzaGVldFwiKSB7XG5cdFx0XHRjb25zdCBub3RlID0gcm9vdC5xdWVyeVNlbGVjdG9yKFwiW2RhdGEtcmVzdG9yZS1ub3RlXVwiKTtcblx0XHRcdGlmIChub3RlKSBub3RlLmhpZGRlbiA9IHRydWU7XG5cdFx0fVxuXHRcdHN5bmNOYXYocm9vdCk7XG5cdH1cbn0pO1xuXG4vKiBFZGl0aW5nIGFuIGFuc3dlcjogdGhlIG9sZCB2ZXJkaWN0IG5vIGxvbmdlciBhcHBsaWVzLiBOb3RoaW5nIGlzIHJlZ3JhZGVkLiAqL1xuY29uc3Qgb25FZGl0ID0gKGV2ZW50KSA9PiB7XG5cdGNvbnN0IHF1ZXN0aW9uID0gZXZlbnQudGFyZ2V0LmNsb3Nlc3Q/LihcIi5xdWVzdGlvblwiKTtcblx0aWYgKCFxdWVzdGlvbiB8fCAhaXNHcmFkYWJsZShxdWVzdGlvbikpIHJldHVybjtcblx0Y29uc3Qgcm9vdCA9IHJvb3RPZihxdWVzdGlvbik7XG5cdGlmICghcm9vdCkgcmV0dXJuO1xuXHRjbGVhckZlZWRiYWNrKHF1ZXN0aW9uKTtcblx0c2V0U3RhdGUocXVlc3Rpb24sIGhhc1ZhbHVlKHF1ZXN0aW9uKSA/IFwiYW5zd2VyZWRcIiA6IFwidW5hdHRlbXB0ZWRcIik7XG5cdHNhdmUocm9vdCwgcXVlc3Rpb24sIGZhbHNlKTtcblx0c3luY05hdihyb290KTtcbn07XG5kb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKFwiaW5wdXRcIiwgb25FZGl0KTtcbmRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoXCJjaGFuZ2VcIiwgb25FZGl0KTtcblxuLyogQ2l0YXRpb24gcGFuZWxzIGFyZSBhbiBleGNsdXNpdmUgZ3JvdXAgdGhyb3VnaCBgPGRldGFpbHMgbmFtZT5gOyBFc2NhcGVcbiAgIGNsb3NlcyB3aGljaGV2ZXIgaXMgb3Blbi4gKi9cbmRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoXCJrZXlkb3duXCIsIChldmVudCkgPT4ge1xuXHRpZiAoZXZlbnQua2V5ICE9PSBcIkVzY2FwZVwiKSByZXR1cm47XG5cdGZvciAoY29uc3Qgb3BlbiBvZiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKFwiLmNpdGVbb3Blbl1cIikpIG9wZW4ub3BlbiA9IGZhbHNlO1xufSk7XG5cbi8qXG4gKiBEcmFnIGFuZCBkcm9wLCBmb3IgdGhlIHF1ZXN0aW9ucyB3aG9zZSBkYXRhIGFza3MgZm9yIGl0LlxuICpcbiAqIEEgcG9pbnRlciBhZmZvcmRhbmNlIGxheWVyZWQgb3ZlciB0aGUgcmVhbCBjb250cm9sLCBuZXZlciBhIHJlcGxhY2VtZW50IGZvclxuICogaXQ6IHRoZSA8c2VsZWN0PiBvciB0ZXh0IGlucHV0IHN0YXlzIHRoZSBrZXlib2FyZCwgdG91Y2ggYW5kIHNjcmVlbi1yZWFkZXJcbiAqIHBhdGggKEhUTUw1IGRyYWcgZXZlbnRzIGRvIG5vdCBmaXJlIGZyb20gdG91Y2gpLCBhbmQgYSBkcm9wIGp1c3Qgc2V0cyBpdHNcbiAqIHZhbHVlLiBOb3RoaW5nIGhlcmUgaXMgbmVlZGVkIHRvIGFuc3dlciBhIHF1ZXN0aW9uLlxuICovXG5jb25zdCBEUk9QUEVEX01TID0gNzAwO1xuXG4vKiogTWFyayB0aGUgYmFuayB3b3JkcyB0aGF0IGFscmVhZHkgYXBwZWFyIGluIHRoaXMgcXVlc3Rpb24ncyBibGFua3MuICovXG5mdW5jdGlvbiBtYXJrVXNlZFdvcmRzKHF1ZXN0aW9uKSB7XG5cdGNvbnN0IGJhbmsgPSBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKFwiLndvcmQtYmFuayAud29yZFtkYXRhLXdvcmRdXCIpO1xuXHRpZiAoIWJhbmsubGVuZ3RoKSByZXR1cm47XG5cdGNvbnN0IHR5cGVkID0gWy4uLnF1ZXN0aW9uLnF1ZXJ5U2VsZWN0b3JBbGwoXCIuYmxhbmtzIGlucHV0W3R5cGU9J3RleHQnXVwiKV1cblx0XHQuZmxhdE1hcCgoaW5wdXQpID0+IG5vcm1hbGl6ZShpbnB1dC52YWx1ZSkuc3BsaXQoXCIgXCIpKVxuXHRcdC5maWx0ZXIoQm9vbGVhbik7XG5cdGZvciAoY29uc3Qgd29yZCBvZiBiYW5rKSB7XG5cdFx0aWYgKHR5cGVkLmluY2x1ZGVzKG5vcm1hbGl6ZSh3b3JkLmRhdGFzZXQud29yZCkpKSB3b3JkLmRhdGFzZXQudXNlZCA9IFwiXCI7XG5cdFx0ZWxzZSBkZWxldGUgd29yZC5kYXRhc2V0LnVzZWQ7XG5cdH1cbn1cblxuLyogVGhlIGJhbmsgZW50cmllcyBhbmQgcm93cyBvZiBvbmUgcXVlc3Rpb24gdGhhdCB0YWtlIGRyb3BzOiBhIG1hdGNoIGFuZCBhIGZpbGwgc2hhcmUgdGhpcy4gKi9cbmZ1bmN0aW9uIGRyYWdEcm9wKHF1ZXN0aW9uKSB7XG5cdGZvciAoY29uc3QgY2hpcCBvZiBxdWVzdGlvbi5xdWVyeVNlbGVjdG9yQWxsKCdbZHJhZ2dhYmxlPVwidHJ1ZVwiXVtkYXRhLWxldHRlcl0sIFtkcmFnZ2FibGU9XCJ0cnVlXCJdW2RhdGEtd29yZF0nKSkge1xuXHRcdGNvbnN0IHBheWxvYWQgPSBjaGlwLmRhdGFzZXQubGV0dGVyID8/IGNoaXAuZGF0YXNldC53b3JkO1xuXHRcdGNoaXAuYWRkRXZlbnRMaXN0ZW5lcihcImRyYWdzdGFydFwiLCAoZXZlbnQpID0+IHtcblx0XHRcdGV2ZW50LmRhdGFUcmFuc2Zlci5zZXREYXRhKFwidGV4dC9wbGFpblwiLCBwYXlsb2FkKTtcblx0XHRcdGV2ZW50LmRhdGFUcmFuc2Zlci5lZmZlY3RBbGxvd2VkID0gXCJjb3B5XCI7XG5cdFx0XHRjaGlwLmRhdGFzZXQuZHJhZ2dpbmcgPSBcIlwiO1xuXHRcdH0pO1xuXHRcdGNoaXAuYWRkRXZlbnRMaXN0ZW5lcihcImRyYWdlbmRcIiwgKCkgPT4gZGVsZXRlIGNoaXAuZGF0YXNldC5kcmFnZ2luZyk7XG5cdH1cblx0Zm9yIChjb25zdCByb3cgb2YgcXVlc3Rpb24ucXVlcnlTZWxlY3RvckFsbChcIltkYXRhLWRyb3BdXCIpKSB7XG5cdFx0Ly8gVGhlIGRyb3Agb25seSBsYW5kcyBpZiBkcmFnb3ZlciBjYW5jZWxzIHRoZSBkZWZhdWx0LlxuXHRcdHJvdy5hZGRFdmVudExpc3RlbmVyKFwiZHJhZ292ZXJcIiwgKGV2ZW50KSA9PiB7XG5cdFx0XHRldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xuXHRcdFx0ZXZlbnQuZGF0YVRyYW5zZmVyLmRyb3BFZmZlY3QgPSBcImNvcHlcIjtcblx0XHRcdHJvdy5kYXRhc2V0Lm92ZXIgPSBcIlwiO1xuXHRcdH0pO1xuXHRcdHJvdy5hZGRFdmVudExpc3RlbmVyKFwiZHJhZ2xlYXZlXCIsIChldmVudCkgPT4ge1xuXHRcdFx0aWYgKCFyb3cuY29udGFpbnMoZXZlbnQucmVsYXRlZFRhcmdldCkpIGRlbGV0ZSByb3cuZGF0YXNldC5vdmVyO1xuXHRcdH0pO1xuXHRcdHJvdy5hZGRFdmVudExpc3RlbmVyKFwiZHJvcFwiLCAoZXZlbnQpID0+IHtcblx0XHRcdGV2ZW50LnByZXZlbnREZWZhdWx0KCk7XG5cdFx0XHRkZWxldGUgcm93LmRhdGFzZXQub3Zlcjtcblx0XHRcdGNvbnN0IGRyb3BwZWQgPSBldmVudC5kYXRhVHJhbnNmZXIuZ2V0RGF0YShcInRleHQvcGxhaW5cIik7XG5cdFx0XHRpZiAoIWRyb3BwZWQgfHwgIWFwcGx5RHJvcChyb3csIGRyb3BwZWQpKSByZXR1cm47XG5cdFx0XHRyb3cuZGF0YXNldC5kcm9wcGVkID0gXCJcIjtcblx0XHRcdHNldFRpbWVvdXQoKCkgPT4gZGVsZXRlIHJvdy5kYXRhc2V0LmRyb3BwZWQsIERST1BQRURfTVMpO1xuXHRcdFx0bWFya1VzZWRXb3Jkcyhyb3cuY2xvc2VzdChcIi5xdWVzdGlvblwiKSk7XG5cdFx0fSk7XG5cdH1cbn1cblxuLyoqXG4gKiBBcHBseSBhIGRyb3BwZWQgdmFsdWUgdG8gdGhlIHJvdydzIGNvbnRyb2wuXG4gKiBBIHNlbGVjdCB0YWtlcyB0aGUgbGV0dGVyIG91dHJpZ2h0OyBhIHRleHQgYmxhbmsgYXBwZW5kcywgYmVjYXVzZSBvbmUgb2ZcbiAqIHRoZW0gaG9sZHMgdGhyZWUgd29yZHMuXG4gKiBAcmV0dXJucyB7Ym9vbGVhbn0gd2hldGhlciBhbnl0aGluZyB3YXMgc2V0XG4gKi9cbmZ1bmN0aW9uIGFwcGx5RHJvcChyb3csIGRyb3BwZWQpIHtcblx0Y29uc3Qgc2VsZWN0ID0gcm93LnF1ZXJ5U2VsZWN0b3IoXCJzZWxlY3RcIik7XG5cdGlmIChzZWxlY3QpIHtcblx0XHRpZiAoIVsuLi5zZWxlY3Qub3B0aW9uc10uc29tZSgob3B0aW9uKSA9PiBvcHRpb24udmFsdWUgPT09IGRyb3BwZWQpKSByZXR1cm4gZmFsc2U7XG5cdFx0c2VsZWN0LnZhbHVlID0gZHJvcHBlZDtcblx0XHRzZWxlY3QuZGlzcGF0Y2hFdmVudChuZXcgRXZlbnQoXCJjaGFuZ2VcIiwgeyBidWJibGVzOiB0cnVlIH0pKTtcblx0XHRyZXR1cm4gdHJ1ZTtcblx0fVxuXG5cdGNvbnN0IGlucHV0ID0gcm93LnF1ZXJ5U2VsZWN0b3IoXCJpbnB1dFt0eXBlPSd0ZXh0J11cIik7XG5cdGlmICghaW5wdXQpIHJldHVybiBmYWxzZTtcblx0Y29uc3QgY3VycmVudCA9IGlucHV0LnZhbHVlLnRyaW0oKTtcblx0aWYgKG5vcm1hbGl6ZShjdXJyZW50KS5zcGxpdChcIiBcIikuaW5jbHVkZXMobm9ybWFsaXplKGRyb3BwZWQpKSkgcmV0dXJuIGZhbHNlO1xuXHRpbnB1dC52YWx1ZSA9IGN1cnJlbnQgPyBgJHtjdXJyZW50fSwgJHtkcm9wcGVkfWAgOiBkcm9wcGVkO1xuXHRpbnB1dC5kaXNwYXRjaEV2ZW50KG5ldyBFdmVudChcImlucHV0XCIsIHsgYnViYmxlczogdHJ1ZSB9KSk7XG5cdHJldHVybiB0cnVlO1xufVxuXG4vKipcbiAqIFdoaWxlIHRoZSByZXN1bHRzIHBhbmVsIHNob3dzLCBTZWUgcmVzdWx0cyByZWFkcyBIaWRlIHJlc3VsdHMgYW5kIGhpZGVzIGl0LiBUaGUgcGFuZWwgaXMgd2F0Y2hlZCByYXRoZXIgdGhhbiB0aGUgY2xpY2ssIHNvIENsZWFyIG15IGFuc3dlcnMgYW5kIFRyeSBtaXNzZWQgcXVlc3Rpb25zIHJlc3RvcmUgdGhlIGxhYmVsIHRvby5cbiAqIEBwYXJhbSB7SFRNTEVsZW1lbnR9IHJvb3QgYSBgW2RhdGEtd29ya3NoZWV0XWAgZWxlbWVudFxuICovXG5mdW5jdGlvbiBpbml0UmVzdWx0c1RvZ2dsZShyb290KSB7XG5cdGNvbnN0IGJ1dHRvbiA9IHJvb3QucXVlcnlTZWxlY3RvcignW2RhdGEtY2hlY2s9XCIjd29ya3NoZWV0XCJdJyk7XG5cdGNvbnN0IHBhbmVsID0gcm9vdC5xdWVyeVNlbGVjdG9yKFwiW2RhdGEtc3VtbWFyeV1cIik7XG5cdGlmICghYnV0dG9uIHx8ICFwYW5lbCkgcmV0dXJuO1xuXHRjb25zdCBzaG93TGFiZWwgPSBidXR0b24udGV4dENvbnRlbnQ7XG5cdGNvbnN0IHN5bmMgPSAoKSA9PiB7XG5cdFx0YnV0dG9uLnRleHRDb250ZW50ID0gcGFuZWwuaGlkZGVuID8gc2hvd0xhYmVsIDogdChcIndvcmtzaGVldFwiLCBcImhpZGVSZXN1bHRzXCIpO1xuXHRcdGJ1dHRvbi5zZXRBdHRyaWJ1dGUoXCJhcmlhLWV4cGFuZGVkXCIsIFN0cmluZyghcGFuZWwuaGlkZGVuKSk7XG5cdH07XG5cdG5ldyBNdXRhdGlvbk9ic2VydmVyKHN5bmMpLm9ic2VydmUocGFuZWwsIHsgYXR0cmlidXRlczogdHJ1ZSwgYXR0cmlidXRlRmlsdGVyOiBbXCJoaWRkZW5cIl0gfSk7XG5cdHN5bmMoKTtcbn1cblxuLyoqXG4gKiBBIHRlcm0ncyBkZWZpbml0aW9uIGFsc28gb3BlbnMgb24gaG92ZXIsIHdpdGggaW50ZW50OiBhIGJlYXQgYmVmb3JlIG9wZW5pbmcsIHNvIGEgcG9pbnRlciBzd2VlcGluZyBhY3Jvc3MgdGhlIGJhbmsgb3BlbnMgbm90aGluZywgYW5kIGEgZ3JhY2UgYmVmb3JlIGNsb3NpbmcsIHNvIHRoZSBwb2ludGVyIGNhbiByZWFjaCB0aGUgc2xpZGUgbGluay4gT25seSBhIGZpbmUgaG92ZXJpbmcgcG9pbnRlciBkb2VzIHRoaXM7IGNsaWNrLCB0YXAsIGtleWJvYXJkIGFuZCBFc2NhcGUga2VlcCB3b3JraW5nIHRocm91Z2ggdGhlIHBvcG92ZXIsIGFuZCBhIGRlZmluaXRpb24gb3BlbmVkIGJ5IGNsaWNrIHN0YXlzIHVudGlsIGRpc21pc3NlZC5cbiAqL1xuZnVuY3Rpb24gaW5pdFRlcm1zKCkge1xuXHRjb25zdCBPUEVOX0RFTEFZID0gNDAwO1xuXHRjb25zdCBDTE9TRV9ERUxBWSA9IDI1MDtcblx0Y29uc3QgaG92ZXJpbmcgPSBtYXRjaE1lZGlhKFwiKGhvdmVyOiBob3ZlcikgYW5kIChwb2ludGVyOiBmaW5lKVwiKTtcblx0ZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbChcIltkYXRhLXdvcmtzaGVldF0gLnRlcm0tYmFuayBsaVwiKS5mb3JFYWNoKChpdGVtLCBpbmRleCkgPT4ge1xuXHRcdGNvbnN0IHRlcm0gPSBpdGVtLnF1ZXJ5U2VsZWN0b3IoXCJidXR0b24udGVybVwiKTtcblx0XHRjb25zdCBkZWZpbml0aW9uID0gaXRlbS5xdWVyeVNlbGVjdG9yKFwiW3BvcG92ZXJdXCIpO1xuXHRcdGlmICghdGVybSB8fCAhZGVmaW5pdGlvbikgcmV0dXJuO1xuXHRcdC8vIHNob3dQb3BvdmVyKCkgaGFzIG5vIGludm9rZXIgdG8gYW5jaG9yIHRvLCBzbyB0aGUgYW5jaG9yIGlzIG5hbWVkLlxuXHRcdHRlcm0uc3R5bGUuYW5jaG9yTmFtZSA9IGAtLXRlcm0tJHtpbmRleH1gO1xuXHRcdGRlZmluaXRpb24uc3R5bGUucG9zaXRpb25BbmNob3IgPSBgLS10ZXJtLSR7aW5kZXh9YDtcblx0XHRsZXQgb3BlbmluZztcblx0XHRsZXQgY2xvc2luZztcblx0XHRsZXQgcGlubmVkID0gZmFsc2U7XG5cdFx0Y29uc3QgaXNPcGVuID0gKCkgPT4gZGVmaW5pdGlvbi5tYXRjaGVzKFwiOnBvcG92ZXItb3BlblwiKTtcblx0XHRjb25zdCBhcm0gPSAoKSA9PiB7XG5cdFx0XHRjbGVhclRpbWVvdXQoY2xvc2luZyk7XG5cdFx0XHRpZiAoIWhvdmVyaW5nLm1hdGNoZXMgfHwgaXNPcGVuKCkpIHJldHVybjtcblx0XHRcdGNsZWFyVGltZW91dChvcGVuaW5nKTtcblx0XHRcdG9wZW5pbmcgPSBzZXRUaW1lb3V0KCgpID0+IGRlZmluaXRpb24uc2hvd1BvcG92ZXIoKSwgT1BFTl9ERUxBWSk7XG5cdFx0fTtcblx0XHRjb25zdCBsZWF2ZSA9ICgpID0+IHtcblx0XHRcdGNsZWFyVGltZW91dChvcGVuaW5nKTtcblx0XHRcdGlmIChwaW5uZWQgfHwgIWlzT3BlbigpKSByZXR1cm47XG5cdFx0XHRjbGVhclRpbWVvdXQoY2xvc2luZyk7XG5cdFx0XHRjbG9zaW5nID0gc2V0VGltZW91dCgoKSA9PiBkZWZpbml0aW9uLmhpZGVQb3BvdmVyKCksIENMT1NFX0RFTEFZKTtcblx0XHR9O1xuXHRcdHRlcm0uYWRkRXZlbnRMaXN0ZW5lcihcInBvaW50ZXJlbnRlclwiLCBhcm0pO1xuXHRcdHRlcm0uYWRkRXZlbnRMaXN0ZW5lcihcInBvaW50ZXJsZWF2ZVwiLCBsZWF2ZSk7XG5cdFx0ZGVmaW5pdGlvbi5hZGRFdmVudExpc3RlbmVyKFwicG9pbnRlcmVudGVyXCIsICgpID0+IGNsZWFyVGltZW91dChjbG9zaW5nKSk7XG5cdFx0ZGVmaW5pdGlvbi5hZGRFdmVudExpc3RlbmVyKFwicG9pbnRlcmxlYXZlXCIsIGxlYXZlKTtcblx0XHQvLyBUaGUgY2xpY2sncyBvd24gdG9nZ2xlIHJ1bnMgYWZ0ZXIgdGhpcyBoYW5kbGVyOiBhbiBvcGVuIGRlZmluaXRpb24gaXMgYWJvdXQgdG8gY2xvc2UsIGEgY2xvc2VkIG9uZSB0byBvcGVuLlxuXHRcdHRlcm0uYWRkRXZlbnRMaXN0ZW5lcihcImNsaWNrXCIsICgpID0+IHtcblx0XHRcdGNsZWFyVGltZW91dChvcGVuaW5nKTtcblx0XHRcdHBpbm5lZCA9ICFpc09wZW4oKTtcblx0XHR9KTtcblx0XHRkZWZpbml0aW9uLmFkZEV2ZW50TGlzdGVuZXIoXCJ0b2dnbGVcIiwgKGV2ZW50KSA9PiB7XG5cdFx0XHRpZiAoZXZlbnQubmV3U3RhdGUgPT09IFwiY2xvc2VkXCIpIHBpbm5lZCA9IGZhbHNlO1xuXHRcdH0pO1xuXHR9KTtcbn1cblxuLyoqIEEgYmxvYiBhcyBhIGRhdGEgVVJJLiAqL1xuY29uc3QgdG9EYXRhVXJpID0gKGJsb2IpID0+XG5cdG5ldyBQcm9taXNlKChyZXNvbHZlKSA9PiB7XG5cdFx0Y29uc3QgcmVhZGVyID0gbmV3IEZpbGVSZWFkZXIoKTtcblx0XHRyZWFkZXIub25sb2FkID0gKCkgPT4gcmVzb2x2ZShyZWFkZXIucmVzdWx0KTtcblx0XHRyZWFkZXIucmVhZEFzRGF0YVVSTChibG9iKTtcblx0fSk7XG5cbi8qKiBBIHN0eWxlc2hlZXQncyB0ZXh0IHdpdGggaXRzIGBAaW1wb3J0YCBydWxlcyBhbmQgbG9jYWwgYHVybCgpYCByZWZlcmVuY2VzIGlubGluZWQsIGZldGNoZWQgaW4gcGFyYWxsZWwuICovXG5hc3luYyBmdW5jdGlvbiBpbmxpbmVDc3ModXJsKSB7XG5cdGNvbnN0IGNzcyA9IGF3YWl0IChhd2FpdCBmZXRjaCh1cmwpKS50ZXh0KCk7XG5cdGNvbnN0IGlubGluZWQgPSBuZXcgTWFwKCk7XG5cdGF3YWl0IFByb21pc2UuYWxsKFtcblx0XHQuLi5bLi4uY3NzLm1hdGNoQWxsKC9AaW1wb3J0XFxzK1tcIiddKFteXCInXSspW1wiJ107Py9nKV0ubWFwKGFzeW5jIChbcnVsZSwgZmlsZV0pID0+IGlubGluZWQuc2V0KHJ1bGUsIGF3YWl0IGlubGluZUNzcyhuZXcgVVJMKGZpbGUsIHVybCkpKSksXG5cdFx0Li4uWy4uLmNzcy5tYXRjaEFsbCgvdXJsXFwoKFtcIiddPykoPyFkYXRhOnxodHRwcz86fCMpKFteKVwiJ10rKVxcMVxcKS9nKV0ubWFwKGFzeW5jIChbcmVmLCAsIGZpbGVdKSA9PiBpbmxpbmVkLnNldChyZWYsIGB1cmwoJHthd2FpdCB0b0RhdGFVcmkoYXdhaXQgKGF3YWl0IGZldGNoKG5ldyBVUkwoZmlsZSwgdXJsKSkpLmJsb2IoKSl9KWApKSxcblx0XSk7XG5cdHJldHVybiBbLi4uaW5saW5lZF0ucmVkdWNlKChvdXQsIFtmcm9tLCB0b10pID0+IG91dC5yZXBsYWNlQWxsKGZyb20sICgpID0+IHRvKSwgY3NzKTtcbn1cblxuLyoqIERvd25sb2FkIHRoaXMgcGFnZSBhcyBvbmUgc2VsZi1jb250YWluZWQgSFRNTCBmaWxlOiBubyBzaXRlIGNocm9tZSwgc3R5bGVzLCBmb250cyBhbmQgc2NyaXB0cyBpbmxpbmVkLCBsaW5rcyBhYnNvbHV0ZS4gKi9cbmFzeW5jIGZ1bmN0aW9uIGRvd25sb2FkUGFnZSgpIHtcblx0Y29uc3QgZG9jID0gbmV3IERPTVBhcnNlcigpLnBhcnNlRnJvbVN0cmluZyhhd2FpdCAoYXdhaXQgZmV0Y2gobG9jYXRpb24ucGF0aG5hbWUpKS50ZXh0KCksIFwidGV4dC9odG1sXCIpO1xuXHQvLyBUaGUgbGF5b3V0IGtlZXBzIHRoZSBwYWdlJ3Mgc2NyaXB0cyBpbnNpZGUgdGhlIHNpdGUgZm9vdGVyOiBrZWVwIHRoZW0sIGRyb3AgdGhlIHJlc3Qgb2YgdGhlIGNocm9tZS5cblx0Y29uc3QgZm9vdGVyID0gZG9jLnF1ZXJ5U2VsZWN0b3IoXCJib2R5ID4gZm9vdGVyXCIpO1xuXHRmb290ZXI/LnF1ZXJ5U2VsZWN0b3JBbGwoXCJzY3JpcHRcIikuZm9yRWFjaCgoc2NyaXB0KSA9PiBmb290ZXIuYmVmb3JlKHNjcmlwdCkpO1xuXHRkb2MucXVlcnlTZWxlY3RvckFsbChcIiN0by1jb250ZW50LCBib2R5ID4gaGVhZGVyLCBib2R5ID4gZm9vdGVyXCIpLmZvckVhY2goKGVsZW1lbnQpID0+IGVsZW1lbnQucmVtb3ZlKCkpO1xuXHRkb2MucXVlcnlTZWxlY3RvckFsbCgnbGlua1tyZWw9XCJpY29uXCJdLCBsaW5rW3JlbD1cInByZWxvYWRcIl0nKS5mb3JFYWNoKChsaW5rKSA9PiBsaW5rLnJlbW92ZSgpKTtcblx0ZG9jLnF1ZXJ5U2VsZWN0b3JBbGwoJ3NjcmlwdFtzcmMkPVwiL2VtYWlsLmpzXCJdLCBzY3JpcHRbc3JjJD1cIi9jb3B5LmpzXCJdLCBzY3JpcHRbc3JjJD1cIi90aGVtZS1wYW5lbC5qc1wiXScpLmZvckVhY2goKHNjcmlwdCkgPT4gc2NyaXB0LnJlbW92ZSgpKTtcblx0YXdhaXQgUHJvbWlzZS5hbGwoW1xuXHRcdC4uLlsuLi5kb2MucXVlcnlTZWxlY3RvckFsbCgnbGlua1tyZWw9XCJzdHlsZXNoZWV0XCJdJyldLm1hcChhc3luYyAobGluaykgPT4ge1xuXHRcdFx0Y29uc3Qgc3R5bGUgPSBkb2MuY3JlYXRlRWxlbWVudChcInN0eWxlXCIpO1xuXHRcdFx0aWYgKGxpbmsubWVkaWEpIHN0eWxlLm1lZGlhID0gbGluay5tZWRpYTtcblx0XHRcdHN0eWxlLnRleHRDb250ZW50ID0gYXdhaXQgaW5saW5lQ3NzKG5ldyBVUkwobGluay5nZXRBdHRyaWJ1dGUoXCJocmVmXCIpLCBsb2NhdGlvbi5ocmVmKSk7XG5cdFx0XHRsaW5rLnJlcGxhY2VXaXRoKHN0eWxlKTtcblx0XHR9KSxcblx0XHQuLi5bLi4uZG9jLnF1ZXJ5U2VsZWN0b3JBbGwoXCJzY3JpcHRbc3JjXVwiKV0ubWFwKGFzeW5jIChzY3JpcHQpID0+IHtcblx0XHRcdGNvbnN0IGlubGluZSA9IGRvYy5jcmVhdGVFbGVtZW50KFwic2NyaXB0XCIpO1xuXHRcdFx0aW5saW5lLnR5cGUgPSBzY3JpcHQudHlwZTtcblx0XHRcdGlubGluZS50ZXh0Q29udGVudCA9IChhd2FpdCAoYXdhaXQgZmV0Y2gobmV3IFVSTChzY3JpcHQuZ2V0QXR0cmlidXRlKFwic3JjXCIpLCBsb2NhdGlvbi5ocmVmKSkpLnRleHQoKSkucmVwbGFjZUFsbChcIjwvc2NyaXB0XCIsIFwiPFxcXFwvc2NyaXB0XCIpO1xuXHRcdFx0c2NyaXB0LnJlcGxhY2VXaXRoKGlubGluZSk7XG5cdFx0fSksXG5cdF0pO1xuXHRmb3IgKGNvbnN0IGVsZW1lbnQgb2YgZG9jLnF1ZXJ5U2VsZWN0b3JBbGwoXCJbaHJlZl0sIFtzcmNdXCIpKSB7XG5cdFx0Zm9yIChjb25zdCBuYW1lIG9mIFtcImhyZWZcIiwgXCJzcmNcIl0pIHtcblx0XHRcdGNvbnN0IHZhbHVlID0gZWxlbWVudC5nZXRBdHRyaWJ1dGUobmFtZSk7XG5cdFx0XHRpZiAodmFsdWUgJiYgIS9eKD86I3xbYS16XVthLXowLTkrLi1dKjopL2kudGVzdCh2YWx1ZSkpIGVsZW1lbnQuc2V0QXR0cmlidXRlKG5hbWUsIG5ldyBVUkwodmFsdWUsIGxvY2F0aW9uLmhyZWYpLmhyZWYpO1xuXHRcdH1cblx0fVxuXHRjb25zdCBsaW5rID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudChcImFcIik7XG5cdGxpbmsuaHJlZiA9IFVSTC5jcmVhdGVPYmplY3RVUkwobmV3IEJsb2IoW2A8IWRvY3R5cGUgaHRtbD5cXG4ke2RvYy5kb2N1bWVudEVsZW1lbnQub3V0ZXJIVE1MfWBdLCB7IHR5cGU6IFwidGV4dC9odG1sXCIgfSkpO1xuXHRsaW5rLmRvd25sb2FkID0gYCR7bG9jYXRpb24ucGF0aG5hbWUuc3BsaXQoXCIvXCIpLmZpbHRlcihCb29sZWFuKS5wb3AoKX0uaHRtbGA7XG5cdGxpbmsuY2xpY2soKTtcblx0VVJMLnJldm9rZU9iamVjdFVSTChsaW5rLmhyZWYpO1xufVxuXG4vKipcbiAqIGA/ZW1iZWRgIHNob3dzIHRoZSB3b3Jrc2hlZXQgd2l0aG91dCB0aGUgc2l0ZSBjaHJvbWUgKHRoZSBzdHlsZXNoZWV0IGhpZGVzIGl0KSBhbmQgYWRkcyBhIGJ1dHRvbiB0aGF0IGRvd25sb2FkcyB0aGUgcGFnZSBhcyBvbmUgZmlsZSBmb3IgYW4gTE1TLiBUaGUgZmlsZSBpcyBtYWRlIGluIHRoZSBicm93c2VyLCBzbyB0aGVyZSBpcyBubyBidWlsZCBzdGVwLlxuICovXG5mdW5jdGlvbiBpbml0RW1iZWQoKSB7XG5cdGlmICghbmV3IFVSTFNlYXJjaFBhcmFtcyhsb2NhdGlvbi5zZWFyY2gpLmhhcyhcImVtYmVkXCIpKSByZXR1cm47XG5cdGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5kYXRhc2V0LmVtYmVkID0gXCJcIjtcblx0Y29uc3QgYmFyID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudChcInBcIik7XG5cdGJhci5jbGFzc05hbWUgPSBcImVtYmVkLWJhclwiO1xuXHRjb25zdCBidXR0b24gPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KFwiYnV0dG9uXCIpO1xuXHRidXR0b24udHlwZSA9IFwiYnV0dG9uXCI7XG5cdGNvbnN0IGxhYmVsID0gdChcIndvcmtzaGVldFwiLCBcImVtYmVkRG93bmxvYWRcIik7XG5cdGJ1dHRvbi50ZXh0Q29udGVudCA9IGxhYmVsO1xuXHRidXR0b24uYWRkRXZlbnRMaXN0ZW5lcihcImNsaWNrXCIsIGFzeW5jICgpID0+IHtcblx0XHRidXR0b24uZGlzYWJsZWQgPSB0cnVlO1xuXHRcdGJ1dHRvbi50ZXh0Q29udGVudCA9IHQoXCJ3b3Jrc2hlZXRcIiwgXCJlbWJlZFByZXBhcmluZ1wiKTtcblx0XHR0cnkge1xuXHRcdFx0YXdhaXQgZG93bmxvYWRQYWdlKCk7XG5cdFx0XHRidXR0b24udGV4dENvbnRlbnQgPSBsYWJlbDtcblx0XHR9IGNhdGNoIHtcblx0XHRcdGJ1dHRvbi50ZXh0Q29udGVudCA9IHQoXCJ3b3Jrc2hlZXRcIiwgXCJlbWJlZEZhaWxlZFwiKTtcblx0XHRcdHNldFRpbWVvdXQoKCkgPT4gKGJ1dHRvbi50ZXh0Q29udGVudCA9IGxhYmVsKSwgNDAwMCk7XG5cdFx0fVxuXHRcdGJ1dHRvbi5kaXNhYmxlZCA9IGZhbHNlO1xuXHR9KTtcblx0YmFyLmFwcGVuZChidXR0b24sIGAgJHt0KFwid29ya3NoZWV0XCIsIFwiZW1iZWRIaW50XCIpfWApO1xuXHRkb2N1bWVudC5xdWVyeVNlbGVjdG9yKFwiI21haW4tY29udGVudFwiKT8ucHJlcGVuZChiYXIpO1xufVxuXG4vKiogV2hhdCBhIGtpbmQncyBzY3JpcHQgZ2V0cyB0byB1c2U6IHRoZSBncmFkZXIncyB0b29scyBhbmQgdGhlIHNoYXJlZCBkcmFnIGFuZCBkcm9wLiAqL1xuY29uc3QgaGVscGVycyA9IHsgbWFyaywgY2hlY2tlZFZhbHVlLCBub3JtYWxpemUsIG1hcmtVc2VkV29yZHMsIGRyYWdEcm9wIH07XG5cbi8qIE9uIGxvYWQsIG9uY2UgZXZlcnkga2luZCdzIHNjcmlwdCBoYXMgcmVnaXN0ZXJlZDogbGV0IGVhY2gga2luZCBlbmhhbmNlIGl0cyBxdWVzdGlvbnMsIHJlc3RvcmUgc2F2ZWQgYW5zd2Vycywgc3RhcnQgdGhlIHF1ZXN0aW9uIGxpc3QuICovXG5mdW5jdGlvbiBpbml0KCkge1xuXHRmb3IgKGNvbnN0IHF1ZXN0aW9uIG9mIGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoXCIucXVlc3Rpb25cIikpIGtpbmRzKClbcXVlc3Rpb24uZGF0YXNldC5raW5kXT8uZW5oYW5jZT8uKHF1ZXN0aW9uLCBoZWxwZXJzKTtcblx0cHJ1bmUoKTtcblx0Zm9yIChjb25zdCByb290IG9mIGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoXCJbZGF0YS13b3Jrc2hlZXRdXCIpKSB7XG5cdFx0Zm9yIChjb25zdCBxdWVzdGlvbiBvZiBxdWVzdGlvbnNJbihyb290LCBcIiN3b3Jrc2hlZXRcIikpIHtcblx0XHRcdGlmICghaXNHcmFkYWJsZShxdWVzdGlvbikpIHNldFN0YXRlKHF1ZXN0aW9uLCBcInNlbGZcIik7XG5cdFx0XHRlbHNlIGlmICghcXVlc3Rpb24uZGF0YXNldC5zdGF0ZSkgc2V0U3RhdGUocXVlc3Rpb24sIFwidW5hdHRlbXB0ZWRcIik7XG5cdFx0fVxuXHRcdGNvbnN0IG5ld2VzdCA9IHJlc3RvcmUocm9vdCk7XG5cdFx0Y29uc3Qgbm90ZSA9IHJvb3QucXVlcnlTZWxlY3RvcihcIltkYXRhLXJlc3RvcmUtbm90ZV1cIik7XG5cdFx0aWYgKG5ld2VzdCAmJiBub3RlKSB7XG5cdFx0XHRjb25zdCB3aGVuID0gbmV3IEludGwuRGF0ZVRpbWVGb3JtYXQoZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LmxhbmcgfHwgXCJlbi1VU1wiLCB7IHdlZWtkYXk6IFwic2hvcnRcIiwgaG91cjogXCJudW1lcmljXCIsIG1pbnV0ZTogXCIyLWRpZ2l0XCIgfSkuZm9ybWF0KG5ld2VzdCk7XG5cdFx0XHRub3RlLnRleHRDb250ZW50ID0gdChcIndvcmtzaGVldFwiLCBcInJlc3RvcmVkXCIsIHsgd2hlbiB9KTtcblx0XHRcdG5vdGUuaGlkZGVuID0gZmFsc2U7XG5cdFx0fVxuXHRcdHN5bmNOYXYocm9vdCk7XG5cdFx0aW5pdFJlc3VsdHNUb2dnbGUocm9vdCk7XG5cdH1cblx0aW5pdFRlcm1zKCk7XG5cdGluaXRFbWJlZCgpO1xufVxuXG5pZiAoZG9jdW1lbnQucmVhZHlTdGF0ZSA9PT0gXCJsb2FkaW5nXCIgfHwgZG9jdW1lbnQucmVhZHlTdGF0ZSA9PT0gXCJpbnRlcmFjdGl2ZVwiKSBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKFwiRE9NQ29udGVudExvYWRlZFwiLCBpbml0LCB7IG9uY2U6IHRydWUgfSk7XG5lbHNlIGluaXQoKTtcbiJdLAogICJtYXBwaW5ncyI6ICI7QUFZQSxJQUFNLEVBQUUsRUFBRSxJQUFJLE9BQU87QUFHckIsSUFBTSxZQUFZLENBQUMsVUFDbEIsTUFDRSxZQUFZLEVBQ1osV0FBVyxVQUFVLEVBQUUsRUFDdkIsV0FBVyxZQUFZLEdBQUcsRUFDMUIsV0FBVyxRQUFRLEdBQUcsRUFDdEIsS0FBSztBQUlSLE9BQU8sV0FBVyxFQUFFLFVBQVU7QUFHOUIsSUFBTSxTQUFTLENBQUMsWUFBWSxRQUFRLFFBQVEsa0JBQWtCO0FBTTlELElBQU0sY0FBYyxDQUFDLE1BQU0sVUFBVTtBQUVwQyxRQUFNLFNBQVMsS0FBSyxRQUFRLEtBQUssSUFBSSxPQUFPLEtBQUssY0FBYyxLQUFLO0FBQ3BFLFNBQU8sQ0FBQyxHQUFJLFFBQVEsaUJBQWlCLFdBQVcsS0FBSyxDQUFDLENBQUU7QUFDekQ7QUFHQSxJQUFNLGVBQWUsQ0FBQyxVQUFVLFNBQVM7QUFDeEMsUUFBTSxRQUFRLFNBQVMsY0FBYyxlQUFlLElBQUksWUFBWTtBQUNwRSxTQUFPLFFBQVEsTUFBTSxRQUFRO0FBQzlCO0FBR0EsSUFBTSxPQUFPLENBQUMsU0FBUyxZQUFZO0FBQ2xDLE1BQUksQ0FBQyxRQUFTO0FBQ2QsVUFBUSxRQUFRLE9BQU8sVUFBVSxVQUFVO0FBQzNDLFFBQU0sTUFBTSxRQUFRLGNBQWMsYUFBYTtBQUMvQyxNQUFJLElBQUssS0FBSSxTQUFTO0FBQ3ZCO0FBRUEsSUFBTSxhQUFhLENBQUMsYUFBYTtBQUNoQyxhQUFXLFVBQVUsU0FBUyxpQkFBaUIsYUFBYSxFQUFHLFFBQU8sT0FBTyxRQUFRO0FBQ3JGLGFBQVcsT0FBTyxTQUFTLGlCQUFpQixhQUFhLEVBQUcsS0FBSSxTQUFTO0FBQzFFO0FBUUEsSUFBTSxXQUFZLE9BQU8sZUFBZSxFQUFFLE9BQU8sQ0FBQyxFQUFFO0FBQ3BELElBQU0sUUFBUSxNQUFNLFNBQVM7QUFNN0IsSUFBTSxhQUFhO0FBQUEsRUFDbEIsYUFBYTtBQUFBLEVBQ2IsVUFBVTtBQUFBLEVBQ1YsT0FBTztBQUFBLEVBQ1AsT0FBTztBQUFBLEVBQ1AsU0FBUztBQUFBLEVBQ1QsTUFBTTtBQUNQO0FBRUEsSUFBTSxhQUFhLENBQUMsYUFBYSxPQUFPLE1BQU0sRUFBRSxTQUFTLFFBQVEsSUFBSSxHQUFHLFVBQVU7QUFHbEYsSUFBTSxXQUFXLENBQUMsYUFDakIsQ0FBQyxHQUFHLFNBQVMsaUJBQWlCLHFCQUFxQixDQUFDLEVBQUUsS0FBSyxDQUFDLFVBQVUsTUFBTSxPQUFPLEtBQ25GLENBQUMsR0FBRyxTQUFTLGlCQUFpQiw0QkFBNEIsQ0FBQyxFQUFFLEtBQUssQ0FBQyxZQUFZLFFBQVEsTUFBTSxLQUFLLE1BQU0sRUFBRTtBQUczRyxJQUFNLFdBQVcsQ0FBQyxVQUFVLFVBQVU7QUFDckMsV0FBUyxRQUFRLFFBQVE7QUFDMUI7QUFHQSxTQUFTLGNBQWMsVUFBVTtBQUNoQyxhQUFXLFFBQVE7QUFDbkIsUUFBTSxXQUFXLFNBQVMsY0FBYyxXQUFXO0FBQ25ELFdBQVMsU0FBUztBQUNsQixXQUFTLGNBQWM7QUFDdkIsV0FBUyxjQUFjLE1BQU0sRUFBRSxTQUFTO0FBQ3pDO0FBUUEsU0FBUyxNQUFNLFVBQVU7QUFDeEIsTUFBSSxDQUFDLFdBQVcsUUFBUSxHQUFHO0FBQzFCLFVBQU0sU0FBUyxTQUFTLGNBQWMsZUFBZTtBQUNyRCxRQUFJLE9BQVEsUUFBTyxPQUFPO0FBQzFCLFdBQU87QUFBQSxFQUNSO0FBQ0EsUUFBTSxFQUFFLE1BQU0sVUFBVSxHQUFHLElBQUksU0FBUztBQUN4QyxhQUFXLFFBQVE7QUFDbkIsUUFBTSxFQUFFLFVBQVUsT0FBTyxPQUFPLE1BQU0sSUFBSSxNQUFNLEVBQUUsSUFBSSxFQUFFLE1BQU0sVUFBVSxLQUFLLE1BQU0sU0FBUyxRQUFRLFdBQVcsSUFBSSxHQUFHLElBQUksT0FBTztBQUNqSSxRQUFNLFdBQVcsU0FBUyxjQUFjLFdBQVc7QUFDbkQsUUFBTSxNQUFNLFNBQVMsY0FBYyxNQUFNO0FBQ3pDLFdBQVMsU0FBUztBQUVsQixNQUFJLENBQUMsVUFBVTtBQUNkLGFBQVMsVUFBVSxhQUFhO0FBQ2hDLGFBQVMsY0FBYyxFQUFFLGFBQWEscUJBQXFCO0FBQzNELFFBQUksU0FBUztBQUNiLFdBQU87QUFBQSxFQUNSO0FBRUEsUUFBTSxRQUFRLFFBQVEsUUFBUSxRQUFRO0FBQ3RDLFFBQU0sUUFBUSxVQUFVLFFBQVEsVUFBVSxRQUFRLFVBQVU7QUFDNUQsV0FBUyxVQUFVLEtBQUs7QUFDeEIsV0FBUyxjQUNSLFVBQVUsVUFDUCxRQUFRLElBQ1AsRUFBRSxhQUFhLG9CQUFvQixFQUFFLE1BQU0sQ0FBQyxJQUM1QyxFQUFFLGFBQWEsZUFBZSxJQUMvQixFQUFFLGFBQWEsaUJBQWlCLEVBQUUsT0FBTyxNQUFNLENBQUMsS0FDaEQsUUFBUSxJQUFJLEVBQUUsVUFBVSxLQUFLLElBQUksRUFBRSxhQUFhLGlCQUFpQixFQUFFLE9BQU8sTUFBTSxDQUFDLElBQUk7QUFDekYsTUFBSSxTQUFTO0FBQ2IsU0FBTztBQUNSO0FBR0EsU0FBUyxNQUFNLFVBQVU7QUFDeEIsZ0JBQWMsUUFBUTtBQUN0QixhQUFXLFNBQVMsU0FBUyxpQkFBaUIscUJBQXFCLEVBQUcsT0FBTSxVQUFVO0FBQ3RGLGFBQVcsU0FBUyxTQUFTLGlCQUFpQixvQkFBb0IsRUFBRyxPQUFNLFFBQVE7QUFDbkYsYUFBVyxVQUFVLFNBQVMsaUJBQWlCLFFBQVEsRUFBRyxRQUFPLFFBQVE7QUFDekUsYUFBVyxPQUFPLFNBQVMsaUJBQWlCLDZCQUE2QixHQUFHO0FBQzNFLFdBQU8sSUFBSSxRQUFRO0FBQ25CLFdBQU8sSUFBSSxRQUFRO0FBQUEsRUFDcEI7QUFDQSxnQkFBYyxRQUFRO0FBQ3RCLGFBQVcsV0FBVyxTQUFTLGlCQUFpQixlQUFlLEVBQUcsU0FBUSxPQUFPO0FBQ2pGLFdBQVMsVUFBVSxXQUFXLFFBQVEsSUFBSSxnQkFBZ0IsTUFBTTtBQUNqRTtBQUdBLFNBQVMsUUFBUSxNQUFNO0FBQ3RCLGFBQVcsWUFBWSxZQUFZLE1BQU0sWUFBWSxHQUFHO0FBQ3ZELFVBQU0sT0FBTyxLQUFLLGNBQWMsa0JBQWtCLFNBQVMsUUFBUSxRQUFRLElBQUk7QUFDL0UsUUFBSSxDQUFDLEtBQU07QUFDWCxVQUFNLFFBQVEsU0FBUyxRQUFRLFNBQVM7QUFDeEMsU0FBSyxRQUFRLFFBQVE7QUFDckIsVUFBTSxTQUFTLEtBQUssY0FBYyxhQUFhO0FBQy9DLFFBQUksT0FBUSxRQUFPLGNBQWMsRUFBRSxhQUFhLFdBQVcsS0FBSyxDQUFDO0FBQUEsRUFDbEU7QUFDRDtBQU9BLElBQU0sU0FBUztBQUdmLElBQU0sU0FBUyxDQUFDLFNBQVM7QUFDeEIsTUFBSSxPQUFPO0FBQ1gsYUFBVyxRQUFRLEtBQU0sU0FBUyxRQUFRLEtBQUssT0FBTyxLQUFLLFlBQVksQ0FBQyxJQUFLO0FBQzdFLFVBQVEsU0FBUyxHQUFHLFNBQVMsRUFBRTtBQUNoQztBQUVBLElBQU0sYUFBYSxDQUFDLE1BQU0sYUFBYSxHQUFHLE1BQU0sR0FBRyxLQUFLLFFBQVEsU0FBUyxJQUFJLFNBQVMsUUFBUSxRQUFRO0FBRXRHLElBQU0sYUFBYSxDQUFDLFFBQVE7QUFDM0IsTUFBSTtBQUNILFdBQU8sYUFBYSxRQUFRLEdBQUc7QUFBQSxFQUNoQyxRQUFRO0FBQ1AsV0FBTztBQUFBLEVBQ1I7QUFDRDtBQUNBLElBQU0sYUFBYSxDQUFDLEtBQUssVUFBVTtBQUNsQyxNQUFJO0FBQ0gsaUJBQWEsUUFBUSxLQUFLLEtBQUs7QUFBQSxFQUNoQyxRQUFRO0FBQUEsRUFFUjtBQUNEO0FBQ0EsSUFBTSxnQkFBZ0IsQ0FBQyxRQUFRO0FBQzlCLE1BQUk7QUFDSCxpQkFBYSxXQUFXLEdBQUc7QUFBQSxFQUM1QixRQUFRO0FBQUEsRUFFUjtBQUNEO0FBR0EsU0FBUyxRQUFRLFVBQVU7QUFDMUIsUUFBTSxVQUFVLENBQUM7QUFDakIsYUFBVyxTQUFTLFNBQVMsaUJBQWlCLDZCQUE2QixFQUFHLFNBQVEsTUFBTSxJQUFJLElBQUksTUFBTTtBQUMxRyxhQUFXLENBQUMsS0FBSyxRQUFRLEtBQUs7QUFBQSxJQUM3QixDQUFDLFVBQVUsUUFBUTtBQUFBLElBQ25CLENBQUMsUUFBUSxvQkFBb0I7QUFBQSxFQUM5QixHQUFHO0FBQ0YsZUFBVyxDQUFDLE9BQU8sT0FBTyxLQUFLLENBQUMsR0FBRyxTQUFTLGlCQUFpQixRQUFRLENBQUMsRUFBRSxRQUFRLEdBQUc7QUFDbEYsVUFBSSxRQUFRLE1BQU0sS0FBSyxNQUFNLEdBQUksU0FBUSxHQUFHLEdBQUcsSUFBSSxRQUFRLFFBQVEsU0FBUyxLQUFLLEVBQUUsSUFBSSxRQUFRO0FBQUEsSUFDaEc7QUFBQSxFQUNEO0FBQ0EsU0FBTztBQUNSO0FBR0EsU0FBUyxNQUFNLFVBQVUsU0FBUztBQUNqQyxhQUFXLENBQUMsS0FBSyxLQUFLLEtBQUssT0FBTyxRQUFRLE9BQU8sR0FBRztBQUNuRCxVQUFNLENBQUMsS0FBSyxLQUFLLElBQUksSUFBSSxNQUFNLEdBQUc7QUFDbEMsUUFBSSxVQUFVLFFBQVc7QUFDeEIsWUFBTSxRQUFRLENBQUMsR0FBRyxTQUFTLGlCQUFpQixxQkFBcUIsQ0FBQyxFQUFFLEtBQUssQ0FBQyxTQUFTLEtBQUssU0FBUyxPQUFPLEtBQUssVUFBVSxLQUFLO0FBQzVILFVBQUksTUFBTyxPQUFNLFVBQVU7QUFDM0I7QUFBQSxJQUNEO0FBQ0EsVUFBTSxXQUFXLFFBQVEsV0FBVyxXQUFXO0FBQy9DLFVBQU0sV0FBVyxDQUFDLEdBQUcsU0FBUyxpQkFBaUIsUUFBUSxDQUFDO0FBQ3hELFVBQU0sVUFBVSxTQUFTLEtBQUssQ0FBQyxTQUFTLEtBQUssUUFBUSxVQUFVLEtBQUssS0FBSyxTQUFTLE9BQU8sS0FBSyxDQUFDO0FBQy9GLFFBQUksUUFBUyxTQUFRLFFBQVE7QUFBQSxFQUM5QjtBQUNBLGdCQUFjLFFBQVE7QUFDdkI7QUFHQSxTQUFTLEtBQUssTUFBTSxVQUFVLFVBQVUsT0FBTztBQUM5QyxRQUFNLFVBQVUsUUFBUSxRQUFRO0FBQ2hDLFFBQU0sTUFBTSxXQUFXLE1BQU0sUUFBUTtBQUNyQyxNQUFJLENBQUMsT0FBTyxLQUFLLE9BQU8sRUFBRSxPQUFRLFFBQU8sY0FBYyxHQUFHO0FBQzFELGFBQVcsS0FBSyxLQUFLLFVBQVUsRUFBRSxHQUFHLEdBQUcsR0FBRyxPQUFPLFNBQVMsUUFBUSxXQUFXLEVBQUUsR0FBRyxHQUFHLEtBQUssSUFBSSxHQUFHLFNBQVMsR0FBRyxRQUFRLENBQUMsQ0FBQztBQUN4SDtBQUdBLFNBQVMsUUFBUSxNQUFNO0FBQ3RCLE1BQUksU0FBUztBQUNiLGFBQVcsWUFBWSxZQUFZLE1BQU0sWUFBWSxHQUFHO0FBQ3ZELFFBQUksQ0FBQyxXQUFXLFFBQVEsRUFBRztBQUMzQixVQUFNLE1BQU0sV0FBVyxNQUFNLFFBQVE7QUFDckMsVUFBTSxNQUFNLFdBQVcsR0FBRztBQUMxQixRQUFJLFFBQVEsS0FBTTtBQUNsQixRQUFJO0FBQ0osUUFBSTtBQUNILGNBQVEsS0FBSyxNQUFNLEdBQUc7QUFBQSxJQUN2QixRQUFRO0FBQ1AsY0FBUTtBQUFBLElBQ1Q7QUFDQSxRQUFJLE9BQU8sTUFBTSxLQUFLLE1BQU0sTUFBTSxPQUFPLFNBQVMsUUFBUSxXQUFXLEVBQUUsS0FBSyxPQUFPLE1BQU0sTUFBTSxVQUFVO0FBQ3hHLG9CQUFjLEdBQUc7QUFDakI7QUFBQSxJQUNEO0FBQ0EsVUFBTSxVQUFVLE1BQU0sQ0FBQztBQUN2QixhQUFTLEtBQUssSUFBSSxRQUFRLE1BQU0sS0FBSyxDQUFDO0FBQ3RDLFFBQUksTUFBTSxRQUFTLE9BQU0sUUFBUTtBQUFBLFFBQzVCLFVBQVMsVUFBVSxTQUFTLFFBQVEsSUFBSSxhQUFhLGFBQWE7QUFBQSxFQUN4RTtBQUNBLFNBQU87QUFDUjtBQUdBLFNBQVMsUUFBUTtBQUNoQixNQUFJO0FBQ0gsZUFBVyxPQUFPLE9BQU8sS0FBSyxZQUFZLEdBQUc7QUFDNUMsVUFBSSxJQUFJLFdBQVcsUUFBUSxLQUFLLENBQUMsSUFBSSxXQUFXLE1BQU0sRUFBRyxjQUFhLFdBQVcsR0FBRztBQUFBLElBQ3JGO0FBQUEsRUFDRCxRQUFRO0FBQUEsRUFFUjtBQUNEO0FBSUEsSUFBTSxXQUFXLENBQUMsTUFBTSxVQUFVLEtBQUssY0FBYyxnQkFBZ0IsS0FBSyxJQUFJO0FBRzlFLFNBQVMsT0FBTyxXQUFXO0FBQzFCLFFBQU0sUUFBUSxFQUFFLE9BQU8sR0FBRyxPQUFPLEdBQUcsU0FBUyxHQUFHLGFBQWEsR0FBRyxNQUFNLEdBQUcsT0FBTyxFQUFFO0FBQ2xGLGFBQVcsWUFBWSxXQUFXO0FBQ2pDLFFBQUksQ0FBQyxXQUFXLFFBQVEsR0FBRztBQUMxQixZQUFNLFFBQVE7QUFDZDtBQUFBLElBQ0Q7QUFDQSxVQUFNLFNBQVM7QUFDZixVQUFNLFFBQVEsU0FBUyxRQUFRO0FBQy9CLFFBQUksU0FBUyxNQUFPLE9BQU0sS0FBSyxLQUFLO0FBQUEsUUFDL0IsT0FBTSxlQUFlO0FBQUEsRUFDM0I7QUFDQSxTQUFPO0FBQ1I7QUFHQSxTQUFTLFVBQVUsT0FBTztBQUN6QixRQUFNLFFBQVEsQ0FBQyxFQUFFLGFBQWEsZ0JBQWdCLEVBQUUsT0FBTyxNQUFNLE9BQU8sT0FBTyxNQUFNLE1BQU0sQ0FBQyxDQUFDO0FBQ3pGLE1BQUksTUFBTSxNQUFPLE9BQU0sS0FBSyxFQUFFLGFBQWEsY0FBYyxFQUFFLE9BQU8sTUFBTSxNQUFNLENBQUMsQ0FBQztBQUNoRixNQUFJLE1BQU0sUUFBUyxPQUFNLEtBQUssRUFBRSxhQUFhLGdCQUFnQixFQUFFLE9BQU8sTUFBTSxRQUFRLENBQUMsQ0FBQztBQUN0RixNQUFJLE1BQU0sWUFBYSxPQUFNLEtBQUssRUFBRSxhQUFhLG9CQUFvQixFQUFFLE9BQU8sTUFBTSxZQUFZLENBQUMsQ0FBQztBQUNsRyxNQUFJLE1BQU0sS0FBTSxPQUFNLEtBQUssRUFBRSxhQUFhLGFBQWEsRUFBRSxPQUFPLE1BQU0sS0FBSyxDQUFDLENBQUM7QUFDN0UsU0FBTyxNQUFNLEtBQUssRUFBRSxVQUFVLEtBQUssQ0FBQztBQUNyQztBQUdBLFNBQVMsYUFBYSxNQUFNLE9BQU8sUUFBUTtBQUMxQyxRQUFNLGNBQWMsc0JBQXNCLEdBQUcsT0FBTztBQUNwRCxRQUFNLE9BQU8sQ0FBQyxHQUFHLEtBQUssaUJBQWlCLG1CQUFtQixDQUFDLEVBQUUsSUFBSSxDQUFDLFlBQVk7QUFDN0UsVUFBTSxTQUFTLENBQUMsR0FBRyxRQUFRLGlCQUFpQixXQUFXLENBQUMsRUFBRSxPQUFPLFVBQVU7QUFDM0UsVUFBTSxNQUFNLFNBQVMsY0FBYyxHQUFHO0FBQ3RDLFVBQU0sT0FBTyxTQUFTLGNBQWMsR0FBRztBQUN2QyxTQUFLLE9BQU8sSUFBSSxRQUFRLEVBQUU7QUFDMUIsU0FBSyxjQUFjLFFBQVEsY0FBYyxvQkFBb0IsR0FBRyxlQUFlLFFBQVE7QUFDdkYsVUFBTSxRQUFRLE9BQU8sT0FBTyxDQUFDLGFBQWEsU0FBUyxRQUFRLFVBQVUsT0FBTyxFQUFFO0FBQzlFLFFBQUksT0FBTyxNQUFNLEtBQUssRUFBRSxhQUFhLGNBQWMsRUFBRSxPQUFPLE9BQU8sT0FBTyxPQUFPLENBQUMsQ0FBQztBQUNuRixXQUFPO0FBQUEsRUFDUixDQUFDO0FBQ0QsTUFBSSxLQUFLLFNBQVMsRUFBRztBQUNyQixRQUFNLE9BQU8sU0FBUyxjQUFjLEtBQUs7QUFDekMsT0FBSyxRQUFRLGVBQWU7QUFDNUIsT0FBSyxZQUFZO0FBQ2pCLFFBQU0sVUFBVSxTQUFTLGNBQWMsSUFBSTtBQUMzQyxVQUFRLGNBQWMsRUFBRSxhQUFhLGdCQUFnQjtBQUNyRCxPQUFLLE9BQU8sU0FBUyxHQUFHLElBQUk7QUFDNUIsU0FBTyxPQUFPLElBQUk7QUFDbkI7QUFHQSxTQUFTLFVBQVUsTUFBTSxPQUFPLFdBQVc7QUFDMUMsUUFBTSxRQUFRLEtBQUssY0FBYyxnQkFBZ0I7QUFDakQsTUFBSSxDQUFDLE1BQU87QUFDWixRQUFNLGNBQWMsY0FBYyxFQUFFLGNBQWMsT0FBTyxNQUFNLEtBQUs7QUFDcEUsUUFBTSxjQUFjLGlCQUFpQixFQUFFLGNBQWMsRUFBRSxhQUFhLFdBQVcsRUFBRSxPQUFPLE1BQU0sTUFBTSxDQUFDO0FBQ3JHLFFBQU0sT0FBTyxNQUFNLGNBQWMscUJBQXFCO0FBQ3RELE9BQUssZ0JBQWdCO0FBQ3JCLGVBQWEsTUFBTSxPQUFPLElBQUk7QUFDOUIsYUFBVyxZQUFZLFdBQVc7QUFDakMsVUFBTSxTQUFTLFdBQVcsUUFBUSxJQUFLLFNBQVMsUUFBUSxTQUFTLGdCQUFpQjtBQUNsRixVQUFNLE9BQU8sU0FBUyxjQUFjLElBQUk7QUFDeEMsU0FBSyxRQUFRLFNBQVM7QUFDdEIsVUFBTSxPQUFPLFNBQVMsY0FBYyxHQUFHO0FBQ3ZDLFNBQUssT0FBTyxNQUFNLFNBQVMsUUFBUSxRQUFRO0FBQzNDLFNBQUssY0FBYyxTQUFTLFFBQVE7QUFDcEMsVUFBTSxRQUFRLFNBQVMsY0FBYyxNQUFNO0FBQzNDLFVBQU0sY0FBYyxFQUFFLGFBQWEsV0FBVyxNQUFNLENBQUM7QUFDckQsU0FBSyxPQUFPLE1BQU0sS0FBSyxLQUFLO0FBQzVCLFNBQUssT0FBTyxJQUFJO0FBQUEsRUFDakI7QUFDQSxRQUFNLGNBQWMsY0FBYyxFQUFFLFNBQVMsRUFBRSxNQUFNLFNBQVMsTUFBTSxXQUFXLE1BQU07QUFDckYsUUFBTSxTQUFTO0FBQ2YsUUFBTSxVQUFVLE1BQU0sY0FBYyxJQUFJO0FBQ3hDLFVBQVEsV0FBVztBQUNuQixVQUFRLE1BQU07QUFDZjtBQUVBLElBQU0sY0FBYyxDQUFDLFNBQVM7QUFDN0IsUUFBTSxRQUFRLEtBQUssY0FBYyxnQkFBZ0I7QUFDakQsTUFBSSxNQUFPLE9BQU0sU0FBUztBQUMzQjtBQUVBLElBQU0sdUJBQXVCLE1BQU0sT0FBTyxXQUFXLGtDQUFrQyxFQUFFO0FBRXpGLFNBQVMsaUJBQWlCLFNBQVMsQ0FBQyxVQUFVO0FBQzdDLFFBQU0sY0FBYyxNQUFNLE9BQU8sUUFBUSxjQUFjO0FBQ3ZELE1BQUksYUFBYTtBQUNoQixVQUFNLE9BQU8sT0FBTyxXQUFXO0FBQy9CLFVBQU0sUUFBUSxZQUFZLFFBQVE7QUFDbEMsVUFBTSxlQUFlLEtBQUssY0FBYyxnQkFBZ0I7QUFDeEQsUUFBSSxVQUFVLGdCQUFnQixnQkFBZ0IsQ0FBQyxhQUFhLFFBQVE7QUFDbkUsbUJBQWEsU0FBUztBQUN0QjtBQUFBLElBQ0Q7QUFDQSxVQUFNLFlBQVksWUFBWSxNQUFNLEtBQUs7QUFDekMsZUFBVyxZQUFZLFdBQVc7QUFDakMsWUFBTSxRQUFRO0FBQ2QsVUFBSSxXQUFXLFFBQVEsRUFBRyxNQUFLLE1BQU0sVUFBVSxJQUFJO0FBQUEsSUFDcEQ7QUFDQSxVQUFNLFFBQVEsT0FBTyxTQUFTO0FBQzlCLFVBQU0sUUFBUSxTQUFTLE1BQU0sS0FBSztBQUNsQyxRQUFJLE1BQU8sT0FBTSxjQUFjLFVBQVUsS0FBSztBQUM5QyxRQUFJLFVBQVUsYUFBYyxXQUFVLE1BQU0sT0FBTyxTQUFTO0FBQzVELFlBQVEsSUFBSTtBQUNaO0FBQUEsRUFDRDtBQUVBLFFBQU0sWUFBWSxNQUFNLE9BQU8sUUFBUSxrQkFBa0I7QUFDekQsTUFBSSxXQUFXO0FBQ2QsVUFBTSxPQUFPLE9BQU8sU0FBUztBQUM3QixVQUFNLFdBQVcsVUFBVSxRQUFRLFdBQVc7QUFDOUMsVUFBTSxRQUFRO0FBQ2QsUUFBSSxXQUFXLFFBQVEsRUFBRyxNQUFLLE1BQU0sVUFBVSxJQUFJO0FBQ25ELFlBQVEsSUFBSTtBQUNaO0FBQUEsRUFDRDtBQUVBLFFBQU0sY0FBYyxNQUFNLE9BQU8sUUFBUSxjQUFjO0FBQ3ZELE1BQUksYUFBYTtBQUNoQixVQUFNLE9BQU8sT0FBTyxXQUFXO0FBQy9CLFVBQU0sWUFBWSxZQUFZLE1BQU0sWUFBWSxRQUFRLEtBQUs7QUFDN0QsVUFBTSxRQUFRLE9BQU8sU0FBUztBQUM5QixlQUFXLFlBQVksV0FBVztBQUNqQyxVQUFJLFNBQVMsUUFBUSxVQUFVLFdBQVcsU0FBUyxRQUFRLFVBQVUsVUFBVztBQUNoRixZQUFNLFFBQVE7QUFDZCxvQkFBYyxXQUFXLE1BQU0sUUFBUSxDQUFDO0FBQUEsSUFDekM7QUFDQSxnQkFBWSxJQUFJO0FBQ2hCLFVBQU0sUUFBUSxTQUFTLE1BQU0sWUFBWSxRQUFRLEtBQUs7QUFDdEQsUUFBSSxNQUFPLE9BQU0sY0FBYyxFQUFFLGFBQWEsY0FBYyxFQUFFLE9BQU8sTUFBTSxRQUFRLE1BQU0sVUFBVSxNQUFNLFlBQVksQ0FBQztBQUN0SCxZQUFRLElBQUk7QUFDWixVQUFNLFFBQVEsVUFBVSxLQUFLLENBQUMsYUFBYSxXQUFXLFFBQVEsS0FBSyxTQUFTLFFBQVEsVUFBVSxPQUFPO0FBQ3JHLFVBQU0sVUFBVSxPQUFPLGNBQWMseUJBQXlCO0FBQzlELFFBQUksU0FBUztBQUNaLGNBQVEsTUFBTTtBQUNkLGNBQVEsZUFBZSxFQUFFLE9BQU8sVUFBVSxVQUFVLHFCQUFxQixJQUFJLFNBQVMsU0FBUyxDQUFDO0FBQUEsSUFDakc7QUFDQTtBQUFBLEVBQ0Q7QUFFQSxRQUFNLGNBQWMsTUFBTSxPQUFPLFFBQVEsY0FBYztBQUN2RCxNQUFJLGFBQWE7QUFDaEIsUUFBSSxDQUFDLE9BQU8sUUFBUSxZQUFZLFFBQVEsT0FBTyxFQUFHO0FBQ2xELFVBQU0sT0FBTyxPQUFPLFdBQVc7QUFDL0IsVUFBTSxRQUFRLFlBQVksUUFBUTtBQUNsQyxlQUFXLFlBQVksWUFBWSxNQUFNLEtBQUssR0FBRztBQUNoRCxZQUFNLFFBQVE7QUFDZCxvQkFBYyxXQUFXLE1BQU0sUUFBUSxDQUFDO0FBQUEsSUFDekM7QUFDQSxVQUFNLFFBQVEsU0FBUyxNQUFNLEtBQUs7QUFDbEMsUUFBSSxNQUFPLE9BQU0sY0FBYztBQUMvQixnQkFBWSxJQUFJO0FBQ2hCLFFBQUksVUFBVSxjQUFjO0FBQzNCLFlBQU0sT0FBTyxLQUFLLGNBQWMscUJBQXFCO0FBQ3JELFVBQUksS0FBTSxNQUFLLFNBQVM7QUFBQSxJQUN6QjtBQUNBLFlBQVEsSUFBSTtBQUFBLEVBQ2I7QUFDRCxDQUFDO0FBR0QsSUFBTSxTQUFTLENBQUMsVUFBVTtBQUN6QixRQUFNLFdBQVcsTUFBTSxPQUFPLFVBQVUsV0FBVztBQUNuRCxNQUFJLENBQUMsWUFBWSxDQUFDLFdBQVcsUUFBUSxFQUFHO0FBQ3hDLFFBQU0sT0FBTyxPQUFPLFFBQVE7QUFDNUIsTUFBSSxDQUFDLEtBQU07QUFDWCxnQkFBYyxRQUFRO0FBQ3RCLFdBQVMsVUFBVSxTQUFTLFFBQVEsSUFBSSxhQUFhLGFBQWE7QUFDbEUsT0FBSyxNQUFNLFVBQVUsS0FBSztBQUMxQixVQUFRLElBQUk7QUFDYjtBQUNBLFNBQVMsaUJBQWlCLFNBQVMsTUFBTTtBQUN6QyxTQUFTLGlCQUFpQixVQUFVLE1BQU07QUFJMUMsU0FBUyxpQkFBaUIsV0FBVyxDQUFDLFVBQVU7QUFDL0MsTUFBSSxNQUFNLFFBQVEsU0FBVTtBQUM1QixhQUFXLFFBQVEsU0FBUyxpQkFBaUIsYUFBYSxFQUFHLE1BQUssT0FBTztBQUMxRSxDQUFDO0FBVUQsSUFBTSxhQUFhO0FBR25CLFNBQVMsY0FBYyxVQUFVO0FBQ2hDLFFBQU0sT0FBTyxTQUFTLGlCQUFpQiw2QkFBNkI7QUFDcEUsTUFBSSxDQUFDLEtBQUssT0FBUTtBQUNsQixRQUFNLFFBQVEsQ0FBQyxHQUFHLFNBQVMsaUJBQWlCLDRCQUE0QixDQUFDLEVBQ3ZFLFFBQVEsQ0FBQyxVQUFVLFVBQVUsTUFBTSxLQUFLLEVBQUUsTUFBTSxHQUFHLENBQUMsRUFDcEQsT0FBTyxPQUFPO0FBQ2hCLGFBQVcsUUFBUSxNQUFNO0FBQ3hCLFFBQUksTUFBTSxTQUFTLFVBQVUsS0FBSyxRQUFRLElBQUksQ0FBQyxFQUFHLE1BQUssUUFBUSxPQUFPO0FBQUEsUUFDakUsUUFBTyxLQUFLLFFBQVE7QUFBQSxFQUMxQjtBQUNEO0FBR0EsU0FBUyxTQUFTLFVBQVU7QUFDM0IsYUFBVyxRQUFRLFNBQVMsaUJBQWlCLGdFQUFnRSxHQUFHO0FBQy9HLFVBQU0sVUFBVSxLQUFLLFFBQVEsVUFBVSxLQUFLLFFBQVE7QUFDcEQsU0FBSyxpQkFBaUIsYUFBYSxDQUFDLFVBQVU7QUFDN0MsWUFBTSxhQUFhLFFBQVEsY0FBYyxPQUFPO0FBQ2hELFlBQU0sYUFBYSxnQkFBZ0I7QUFDbkMsV0FBSyxRQUFRLFdBQVc7QUFBQSxJQUN6QixDQUFDO0FBQ0QsU0FBSyxpQkFBaUIsV0FBVyxNQUFNLE9BQU8sS0FBSyxRQUFRLFFBQVE7QUFBQSxFQUNwRTtBQUNBLGFBQVcsT0FBTyxTQUFTLGlCQUFpQixhQUFhLEdBQUc7QUFFM0QsUUFBSSxpQkFBaUIsWUFBWSxDQUFDLFVBQVU7QUFDM0MsWUFBTSxlQUFlO0FBQ3JCLFlBQU0sYUFBYSxhQUFhO0FBQ2hDLFVBQUksUUFBUSxPQUFPO0FBQUEsSUFDcEIsQ0FBQztBQUNELFFBQUksaUJBQWlCLGFBQWEsQ0FBQyxVQUFVO0FBQzVDLFVBQUksQ0FBQyxJQUFJLFNBQVMsTUFBTSxhQUFhLEVBQUcsUUFBTyxJQUFJLFFBQVE7QUFBQSxJQUM1RCxDQUFDO0FBQ0QsUUFBSSxpQkFBaUIsUUFBUSxDQUFDLFVBQVU7QUFDdkMsWUFBTSxlQUFlO0FBQ3JCLGFBQU8sSUFBSSxRQUFRO0FBQ25CLFlBQU0sVUFBVSxNQUFNLGFBQWEsUUFBUSxZQUFZO0FBQ3ZELFVBQUksQ0FBQyxXQUFXLENBQUMsVUFBVSxLQUFLLE9BQU8sRUFBRztBQUMxQyxVQUFJLFFBQVEsVUFBVTtBQUN0QixpQkFBVyxNQUFNLE9BQU8sSUFBSSxRQUFRLFNBQVMsVUFBVTtBQUN2RCxvQkFBYyxJQUFJLFFBQVEsV0FBVyxDQUFDO0FBQUEsSUFDdkMsQ0FBQztBQUFBLEVBQ0Y7QUFDRDtBQVFBLFNBQVMsVUFBVSxLQUFLLFNBQVM7QUFDaEMsUUFBTSxTQUFTLElBQUksY0FBYyxRQUFRO0FBQ3pDLE1BQUksUUFBUTtBQUNYLFFBQUksQ0FBQyxDQUFDLEdBQUcsT0FBTyxPQUFPLEVBQUUsS0FBSyxDQUFDLFdBQVcsT0FBTyxVQUFVLE9BQU8sRUFBRyxRQUFPO0FBQzVFLFdBQU8sUUFBUTtBQUNmLFdBQU8sY0FBYyxJQUFJLE1BQU0sVUFBVSxFQUFFLFNBQVMsS0FBSyxDQUFDLENBQUM7QUFDM0QsV0FBTztBQUFBLEVBQ1I7QUFFQSxRQUFNLFFBQVEsSUFBSSxjQUFjLG9CQUFvQjtBQUNwRCxNQUFJLENBQUMsTUFBTyxRQUFPO0FBQ25CLFFBQU0sVUFBVSxNQUFNLE1BQU0sS0FBSztBQUNqQyxNQUFJLFVBQVUsT0FBTyxFQUFFLE1BQU0sR0FBRyxFQUFFLFNBQVMsVUFBVSxPQUFPLENBQUMsRUFBRyxRQUFPO0FBQ3ZFLFFBQU0sUUFBUSxVQUFVLEdBQUcsT0FBTyxLQUFLLE9BQU8sS0FBSztBQUNuRCxRQUFNLGNBQWMsSUFBSSxNQUFNLFNBQVMsRUFBRSxTQUFTLEtBQUssQ0FBQyxDQUFDO0FBQ3pELFNBQU87QUFDUjtBQU1BLFNBQVMsa0JBQWtCLE1BQU07QUFDaEMsUUFBTSxTQUFTLEtBQUssY0FBYywyQkFBMkI7QUFDN0QsUUFBTSxRQUFRLEtBQUssY0FBYyxnQkFBZ0I7QUFDakQsTUFBSSxDQUFDLFVBQVUsQ0FBQyxNQUFPO0FBQ3ZCLFFBQU0sWUFBWSxPQUFPO0FBQ3pCLFFBQU0sT0FBTyxNQUFNO0FBQ2xCLFdBQU8sY0FBYyxNQUFNLFNBQVMsWUFBWSxFQUFFLGFBQWEsYUFBYTtBQUM1RSxXQUFPLGFBQWEsaUJBQWlCLE9BQU8sQ0FBQyxNQUFNLE1BQU0sQ0FBQztBQUFBLEVBQzNEO0FBQ0EsTUFBSSxpQkFBaUIsSUFBSSxFQUFFLFFBQVEsT0FBTyxFQUFFLFlBQVksTUFBTSxpQkFBaUIsQ0FBQyxRQUFRLEVBQUUsQ0FBQztBQUMzRixPQUFLO0FBQ047QUFLQSxTQUFTLFlBQVk7QUFDcEIsUUFBTSxhQUFhO0FBQ25CLFFBQU0sY0FBYztBQUNwQixRQUFNLFdBQVcsV0FBVyxvQ0FBb0M7QUFDaEUsV0FBUyxpQkFBaUIsZ0NBQWdDLEVBQUUsUUFBUSxDQUFDLE1BQU0sVUFBVTtBQUNwRixVQUFNLE9BQU8sS0FBSyxjQUFjLGFBQWE7QUFDN0MsVUFBTSxhQUFhLEtBQUssY0FBYyxXQUFXO0FBQ2pELFFBQUksQ0FBQyxRQUFRLENBQUMsV0FBWTtBQUUxQixTQUFLLE1BQU0sYUFBYSxVQUFVLEtBQUs7QUFDdkMsZUFBVyxNQUFNLGlCQUFpQixVQUFVLEtBQUs7QUFDakQsUUFBSTtBQUNKLFFBQUk7QUFDSixRQUFJLFNBQVM7QUFDYixVQUFNLFNBQVMsTUFBTSxXQUFXLFFBQVEsZUFBZTtBQUN2RCxVQUFNLE1BQU0sTUFBTTtBQUNqQixtQkFBYSxPQUFPO0FBQ3BCLFVBQUksQ0FBQyxTQUFTLFdBQVcsT0FBTyxFQUFHO0FBQ25DLG1CQUFhLE9BQU87QUFDcEIsZ0JBQVUsV0FBVyxNQUFNLFdBQVcsWUFBWSxHQUFHLFVBQVU7QUFBQSxJQUNoRTtBQUNBLFVBQU0sUUFBUSxNQUFNO0FBQ25CLG1CQUFhLE9BQU87QUFDcEIsVUFBSSxVQUFVLENBQUMsT0FBTyxFQUFHO0FBQ3pCLG1CQUFhLE9BQU87QUFDcEIsZ0JBQVUsV0FBVyxNQUFNLFdBQVcsWUFBWSxHQUFHLFdBQVc7QUFBQSxJQUNqRTtBQUNBLFNBQUssaUJBQWlCLGdCQUFnQixHQUFHO0FBQ3pDLFNBQUssaUJBQWlCLGdCQUFnQixLQUFLO0FBQzNDLGVBQVcsaUJBQWlCLGdCQUFnQixNQUFNLGFBQWEsT0FBTyxDQUFDO0FBQ3ZFLGVBQVcsaUJBQWlCLGdCQUFnQixLQUFLO0FBRWpELFNBQUssaUJBQWlCLFNBQVMsTUFBTTtBQUNwQyxtQkFBYSxPQUFPO0FBQ3BCLGVBQVMsQ0FBQyxPQUFPO0FBQUEsSUFDbEIsQ0FBQztBQUNELGVBQVcsaUJBQWlCLFVBQVUsQ0FBQyxVQUFVO0FBQ2hELFVBQUksTUFBTSxhQUFhLFNBQVUsVUFBUztBQUFBLElBQzNDLENBQUM7QUFBQSxFQUNGLENBQUM7QUFDRjtBQUdBLElBQU0sWUFBWSxDQUFDLFNBQ2xCLElBQUksUUFBUSxDQUFDLFlBQVk7QUFDeEIsUUFBTSxTQUFTLElBQUksV0FBVztBQUM5QixTQUFPLFNBQVMsTUFBTSxRQUFRLE9BQU8sTUFBTTtBQUMzQyxTQUFPLGNBQWMsSUFBSTtBQUMxQixDQUFDO0FBR0YsZUFBZSxVQUFVLEtBQUs7QUFDN0IsUUFBTSxNQUFNLE9BQU8sTUFBTSxNQUFNLEdBQUcsR0FBRyxLQUFLO0FBQzFDLFFBQU0sVUFBVSxvQkFBSSxJQUFJO0FBQ3hCLFFBQU0sUUFBUSxJQUFJO0FBQUEsSUFDakIsR0FBRyxDQUFDLEdBQUcsSUFBSSxTQUFTLCtCQUErQixDQUFDLEVBQUUsSUFBSSxPQUFPLENBQUMsTUFBTSxJQUFJLE1BQU0sUUFBUSxJQUFJLE1BQU0sTUFBTSxVQUFVLElBQUksSUFBSSxNQUFNLEdBQUcsQ0FBQyxDQUFDLENBQUM7QUFBQSxJQUN4SSxHQUFHLENBQUMsR0FBRyxJQUFJLFNBQVMsK0NBQStDLENBQUMsRUFBRSxJQUFJLE9BQU8sQ0FBQyxLQUFLLEVBQUUsSUFBSSxNQUFNLFFBQVEsSUFBSSxLQUFLLE9BQU8sTUFBTSxVQUFVLE9BQU8sTUFBTSxNQUFNLElBQUksSUFBSSxNQUFNLEdBQUcsQ0FBQyxHQUFHLEtBQUssQ0FBQyxDQUFDLEdBQUcsQ0FBQztBQUFBLEVBQy9MLENBQUM7QUFDRCxTQUFPLENBQUMsR0FBRyxPQUFPLEVBQUUsT0FBTyxDQUFDLEtBQUssQ0FBQyxNQUFNLEVBQUUsTUFBTSxJQUFJLFdBQVcsTUFBTSxNQUFNLEVBQUUsR0FBRyxHQUFHO0FBQ3BGO0FBR0EsZUFBZSxlQUFlO0FBQzdCLFFBQU0sTUFBTSxJQUFJLFVBQVUsRUFBRSxnQkFBZ0IsT0FBTyxNQUFNLE1BQU0sU0FBUyxRQUFRLEdBQUcsS0FBSyxHQUFHLFdBQVc7QUFFdEcsUUFBTSxTQUFTLElBQUksY0FBYyxlQUFlO0FBQ2hELFVBQVEsaUJBQWlCLFFBQVEsRUFBRSxRQUFRLENBQUMsV0FBVyxPQUFPLE9BQU8sTUFBTSxDQUFDO0FBQzVFLE1BQUksaUJBQWlCLDJDQUEyQyxFQUFFLFFBQVEsQ0FBQyxZQUFZLFFBQVEsT0FBTyxDQUFDO0FBQ3ZHLE1BQUksaUJBQWlCLHVDQUF1QyxFQUFFLFFBQVEsQ0FBQ0EsVUFBU0EsTUFBSyxPQUFPLENBQUM7QUFDN0YsTUFBSSxpQkFBaUIsbUZBQW1GLEVBQUUsUUFBUSxDQUFDLFdBQVcsT0FBTyxPQUFPLENBQUM7QUFDN0ksUUFBTSxRQUFRLElBQUk7QUFBQSxJQUNqQixHQUFHLENBQUMsR0FBRyxJQUFJLGlCQUFpQix3QkFBd0IsQ0FBQyxFQUFFLElBQUksT0FBT0EsVUFBUztBQUMxRSxZQUFNLFFBQVEsSUFBSSxjQUFjLE9BQU87QUFDdkMsVUFBSUEsTUFBSyxNQUFPLE9BQU0sUUFBUUEsTUFBSztBQUNuQyxZQUFNLGNBQWMsTUFBTSxVQUFVLElBQUksSUFBSUEsTUFBSyxhQUFhLE1BQU0sR0FBRyxTQUFTLElBQUksQ0FBQztBQUNyRixNQUFBQSxNQUFLLFlBQVksS0FBSztBQUFBLElBQ3ZCLENBQUM7QUFBQSxJQUNELEdBQUcsQ0FBQyxHQUFHLElBQUksaUJBQWlCLGFBQWEsQ0FBQyxFQUFFLElBQUksT0FBTyxXQUFXO0FBQ2pFLFlBQU0sU0FBUyxJQUFJLGNBQWMsUUFBUTtBQUN6QyxhQUFPLE9BQU8sT0FBTztBQUNyQixhQUFPLGVBQWUsT0FBTyxNQUFNLE1BQU0sSUFBSSxJQUFJLE9BQU8sYUFBYSxLQUFLLEdBQUcsU0FBUyxJQUFJLENBQUMsR0FBRyxLQUFLLEdBQUcsV0FBVyxhQUFZLFlBQVk7QUFDekksYUFBTyxZQUFZLE1BQU07QUFBQSxJQUMxQixDQUFDO0FBQUEsRUFDRixDQUFDO0FBQ0QsYUFBVyxXQUFXLElBQUksaUJBQWlCLGVBQWUsR0FBRztBQUM1RCxlQUFXLFFBQVEsQ0FBQyxRQUFRLEtBQUssR0FBRztBQUNuQyxZQUFNLFFBQVEsUUFBUSxhQUFhLElBQUk7QUFDdkMsVUFBSSxTQUFTLENBQUMsNkJBQTZCLEtBQUssS0FBSyxFQUFHLFNBQVEsYUFBYSxNQUFNLElBQUksSUFBSSxPQUFPLFNBQVMsSUFBSSxFQUFFLElBQUk7QUFBQSxJQUN0SDtBQUFBLEVBQ0Q7QUFDQSxRQUFNLE9BQU8sU0FBUyxjQUFjLEdBQUc7QUFDdkMsT0FBSyxPQUFPLElBQUksZ0JBQWdCLElBQUksS0FBSyxDQUFDO0FBQUEsRUFBb0IsSUFBSSxnQkFBZ0IsU0FBUyxFQUFFLEdBQUcsRUFBRSxNQUFNLFlBQVksQ0FBQyxDQUFDO0FBQ3RILE9BQUssV0FBVyxHQUFHLFNBQVMsU0FBUyxNQUFNLEdBQUcsRUFBRSxPQUFPLE9BQU8sRUFBRSxJQUFJLENBQUM7QUFDckUsT0FBSyxNQUFNO0FBQ1gsTUFBSSxnQkFBZ0IsS0FBSyxJQUFJO0FBQzlCO0FBS0EsU0FBUyxZQUFZO0FBQ3BCLE1BQUksQ0FBQyxJQUFJLGdCQUFnQixTQUFTLE1BQU0sRUFBRSxJQUFJLE9BQU8sRUFBRztBQUN4RCxXQUFTLGdCQUFnQixRQUFRLFFBQVE7QUFDekMsUUFBTSxNQUFNLFNBQVMsY0FBYyxHQUFHO0FBQ3RDLE1BQUksWUFBWTtBQUNoQixRQUFNLFNBQVMsU0FBUyxjQUFjLFFBQVE7QUFDOUMsU0FBTyxPQUFPO0FBQ2QsUUFBTSxRQUFRLEVBQUUsYUFBYSxlQUFlO0FBQzVDLFNBQU8sY0FBYztBQUNyQixTQUFPLGlCQUFpQixTQUFTLFlBQVk7QUFDNUMsV0FBTyxXQUFXO0FBQ2xCLFdBQU8sY0FBYyxFQUFFLGFBQWEsZ0JBQWdCO0FBQ3BELFFBQUk7QUFDSCxZQUFNLGFBQWE7QUFDbkIsYUFBTyxjQUFjO0FBQUEsSUFDdEIsUUFBUTtBQUNQLGFBQU8sY0FBYyxFQUFFLGFBQWEsYUFBYTtBQUNqRCxpQkFBVyxNQUFPLE9BQU8sY0FBYyxPQUFRLEdBQUk7QUFBQSxJQUNwRDtBQUNBLFdBQU8sV0FBVztBQUFBLEVBQ25CLENBQUM7QUFDRCxNQUFJLE9BQU8sUUFBUSxJQUFJLEVBQUUsYUFBYSxXQUFXLENBQUMsRUFBRTtBQUNwRCxXQUFTLGNBQWMsZUFBZSxHQUFHLFFBQVEsR0FBRztBQUNyRDtBQUdBLElBQU0sVUFBVSxFQUFFLE1BQU0sY0FBYyxXQUFXLGVBQWUsU0FBUztBQUd6RSxTQUFTLE9BQU87QUFDZixhQUFXLFlBQVksU0FBUyxpQkFBaUIsV0FBVyxFQUFHLE9BQU0sRUFBRSxTQUFTLFFBQVEsSUFBSSxHQUFHLFVBQVUsVUFBVSxPQUFPO0FBQzFILFFBQU07QUFDTixhQUFXLFFBQVEsU0FBUyxpQkFBaUIsa0JBQWtCLEdBQUc7QUFDakUsZUFBVyxZQUFZLFlBQVksTUFBTSxZQUFZLEdBQUc7QUFDdkQsVUFBSSxDQUFDLFdBQVcsUUFBUSxFQUFHLFVBQVMsVUFBVSxNQUFNO0FBQUEsZUFDM0MsQ0FBQyxTQUFTLFFBQVEsTUFBTyxVQUFTLFVBQVUsYUFBYTtBQUFBLElBQ25FO0FBQ0EsVUFBTSxTQUFTLFFBQVEsSUFBSTtBQUMzQixVQUFNLE9BQU8sS0FBSyxjQUFjLHFCQUFxQjtBQUNyRCxRQUFJLFVBQVUsTUFBTTtBQUNuQixZQUFNLE9BQU8sSUFBSSxLQUFLLGVBQWUsU0FBUyxnQkFBZ0IsUUFBUSxTQUFTLEVBQUUsU0FBUyxTQUFTLE1BQU0sV0FBVyxRQUFRLFVBQVUsQ0FBQyxFQUFFLE9BQU8sTUFBTTtBQUN0SixXQUFLLGNBQWMsRUFBRSxhQUFhLFlBQVksRUFBRSxLQUFLLENBQUM7QUFDdEQsV0FBSyxTQUFTO0FBQUEsSUFDZjtBQUNBLFlBQVEsSUFBSTtBQUNaLHNCQUFrQixJQUFJO0FBQUEsRUFDdkI7QUFDQSxZQUFVO0FBQ1YsWUFBVTtBQUNYO0FBRUEsSUFBSSxTQUFTLGVBQWUsYUFBYSxTQUFTLGVBQWUsY0FBZSxVQUFTLGlCQUFpQixvQkFBb0IsTUFBTSxFQUFFLE1BQU0sS0FBSyxDQUFDO0FBQUEsSUFDN0ksTUFBSzsiLAogICJuYW1lcyI6IFsibGluayJdCn0K
