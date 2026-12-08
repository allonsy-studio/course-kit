// assets/scripts/theme-panel.js
var ENDPOINT = "/.course-kit/theme";
var t = (key, vars = {}) => window.ckCopy.t("themePanel", key, vars);
var STORE = "course-kit:theme-panel";
var GROUPS = [
  { legend: "brand", tokens: [["accent", "brandColor"], ["accent-text", "brandColorForText"], ["on-accent", "textOnBrandColor"], ["accent-secondary", "wayfindingColor"], ["on-accent-secondary", "textOnWayfindingColor"]] },
  { legend: "page", tokens: [["page", "pageBackground"], ["surface", "cardsAndPanels"], ["border", "linesAndBorders"]] },
  { legend: "text", tokens: [["text", "bodyText"], ["text-muted", "secondaryText"], ["link", "links"]] }
];
var CONTRAST = [
  ["text", "page", 4.5],
  ["text-muted", "page", 4.5],
  ["accent-text", "page", 4.5],
  ["link", "page", 4.5],
  ["on-accent", "accent", 4.5]
];
var read = (storage, key, fallback) => {
  try {
    const value = storage.getItem(`${STORE}:${key}`);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
};
var write = (storage, key, value) => {
  try {
    if (value === void 0) storage.removeItem(`${STORE}:${key}`);
    else storage.setItem(`${STORE}:${key}`, JSON.stringify(value));
  } catch {
  }
};
var toCss = (value) => typeof value === "string" ? value : `light-dark(${value.light}, ${value.dark})`;
var clone = (value) => structuredClone(value);
var hex = ([r, g, b]) => `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
var luminance = ([r, g, b]) => {
  const channel = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
var ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
var over = ([r, g, b, a], [br, bg, bb]) => {
  const t2 = a / 255;
  return [Math.round(r * t2 + br * (1 - t2)), Math.round(g * t2 + bg * (1 - t2)), Math.round(b * t2 + bb * (1 - t2)), 255];
};
var STYLES = `
:host {
	all: initial;
	color-scheme: light dark;
	--tp-bg: light-dark(#fff, #1d1f27);
	--tp-text: light-dark(#1d1f27, #eceef4);
	--tp-muted: light-dark(#555b6e, #a9aec0);
	--tp-line: light-dark(#c4c8d4, #454959);
	--tp-focus: light-dark(#0b57d0, #8ab4f8);
	--tp-good: light-dark(#1d6b3c, #86d7a4);
	--tp-bad: light-dark(#a3261a, #ff9d8f);
	--tp-gap: 0.75rem;
	font: 0.875rem/1.45 system-ui, sans-serif;
}

* { box-sizing: border-box; }

:focus-visible {
	outline: 2px solid var(--tp-focus);
	outline-offset: 2px;
}

button, input, select { font: inherit; color: inherit; }

button {
	min-block-size: 2rem;
	min-inline-size: 2rem;
	padding-inline: 0.75rem;
	border: 1px solid var(--tp-line);
	border-radius: 0.375rem;
	background: var(--tp-bg);
	cursor: pointer;
}

button:disabled { opacity: 0.5; cursor: not-allowed; }

[hidden] { display: none !important; }

.launcher {
	position: fixed;
	inset-inline-end: 0;
	inset-block-start: 50%;
	translate: 0 -50%;
	z-index: 2147483646;
	writing-mode: vertical-rl;
	padding: 0.75rem 0.4rem;
	border-inline-end: 0;
	border-start-end-radius: 0;
	border-end-end-radius: 0;
	color: var(--tp-text);
	box-shadow: 0 2px 8px rgb(0 0 0 / 20%);
}

.panel {
	position: fixed;
	inset: auto;
	inset-inline-end: var(--tp-gap);
	inset-block-start: 50%;
	translate: 0 -50%;
	margin: 0;
	z-index: 2147483647;
	inline-size: min(22rem, 100vw - 2 * var(--tp-gap));
	max-block-size: calc(100dvh - 2 * var(--tp-gap));
	overflow: auto;
	overscroll-behavior: contain;
	scrollbar-gutter: stable;
	padding: 0;
	border: 1px solid var(--tp-line);
	border-radius: 0.5rem;
	background: var(--tp-bg);
	color: var(--tp-text);
	box-shadow: 0 8px 28px rgb(0 0 0 / 25%);
	container-type: inline-size;

	opacity: 1;
	transform: none;
	transition-property: opacity, transform, display, overlay;
	transition-duration: 0.2s;
	transition-timing-function: ease-out;
	transition-behavior: allow-discrete;
}

.panel:not([popover]) { display: block; }

.panel:popover-open {
	@starting-style {
		opacity: 0;
		transform: translateX(1rem);
	}
}

.panel[popover]:not(:popover-open) {
	opacity: 0;
	transform: translateX(1rem);
}

@media (width < 40rem) {
	.panel {
		inset-inline: 0;
		inset-block: auto 0;
		translate: none;
		inline-size: 100%;
		max-block-size: 70dvh;
		border-end-start-radius: 0;
		border-end-end-radius: 0;
		padding-block-end: env(safe-area-inset-bottom);
	}
}

.main > summary {
	position: sticky;
	inset-block-start: 0;
	z-index: 1;
	display: flex;
	align-items: center;
	gap: 0.5rem;
	padding-block: 0.5rem;
	padding-inline: 0.75rem 3rem;
	background: var(--tp-bg);
	border-block-end: 1px solid var(--tp-line);
	cursor: pointer;
}

.main:not([open]) > summary { border-block-end: 0; }

h2 { margin: 0; font-size: 1rem; }

.flag { font-size: 0.75rem; color: var(--tp-muted); }

.close {
	position: absolute;
	inset-block-start: 0.375rem;
	inset-inline-end: 0.375rem;
	z-index: 2;
	padding: 0;
}

.body {
	display: grid;
	gap: 0.75rem;
	padding: 0.75rem;
}

fieldset {
	margin: 0;
	padding: 0.5rem 0.75rem 0.75rem;
	border: 1px solid var(--tp-line);
	border-radius: 0.375rem;
	display: grid;
	gap: 0.5rem;
}

legend { padding-inline: 0.25rem; font-weight: 600; }

.modes { display: flex; gap: 1rem; }

.row {
	display: grid;
	grid-template-columns: 2.25rem 1fr;
	grid-template-areas: "swatch label" "swatch value" ". contrast";
	column-gap: 0.5rem;
	align-items: center;
}

.row label { grid-area: label; }
.row input[type="color"] {
	grid-area: swatch;
	inline-size: 2.25rem;
	block-size: 2.25rem;
	padding: 0;
	border: 1px solid var(--tp-line);
	border-radius: 0.375rem;
	background: none;
	forced-color-adjust: none;
}
.row input[type="text"] {
	grid-area: value;
	inline-size: 100%;
	min-block-size: 1.75rem;
	padding-inline: 0.375rem;
	border: 1px solid var(--tp-line);
	border-radius: 0.25rem;
	background: var(--tp-bg);
	font-family: ui-monospace, monospace;
	font-size: 0.8125rem;
}
.row input[type="text"]:user-invalid { border-color: var(--tp-bad); }
.row output { grid-area: contrast; font-size: 0.75rem; }
.row output[data-pass="true"] { color: var(--tp-good); }
.row output[data-pass="false"] { color: var(--tp-bad); }
.role { grid-column: 2; font-size: 0.75rem; color: var(--tp-muted); }

.advanced > summary { cursor: pointer; font-weight: 600; }
.advanced[open] > summary { margin-block-end: 0.5rem; }
.advanced > div { display: grid; gap: 0.75rem; }

menu {
	display: flex;
	flex-wrap: wrap;
	gap: 0.5rem;
	margin: 0;
	padding: 0;
	list-style: none;
}

.save { font-weight: 600; }

.status { min-block-size: 1.25rem; font-size: 0.8125rem; }

.probe { position: absolute; inline-size: 0; block-size: 0; overflow: hidden; }

@container (inline-size < 16rem) {
	.row { grid-template-columns: 1fr; grid-template-areas: "label" "swatch" "value" "contrast"; }
	.role { grid-column: 1; }
}

@supports (interpolate-size: allow-keywords) {
	:host { interpolate-size: allow-keywords; }
	.main::details-content {
		block-size: 0;
		overflow: clip;
		transition: block-size 0.2s ease-out, content-visibility 0.2s;
		transition-behavior: allow-discrete;
	}
	.main[open]::details-content { block-size: auto; }
}

@media (prefers-reduced-motion: reduce) {
	.panel, .panel:popover-open, .panel[popover]:not(:popover-open) { transform: none; transition-duration: 0.01s; }
	.main::details-content { transition: none; }
}
`;
var ThemePanel = class extends HTMLElement {
  async connectedCallback() {
    if (this.shadowRoot) return;
    let data;
    try {
      const response = await fetch(ENDPOINT, { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      data = await response.json();
    } catch {
      this.remove();
      return;
    }
    this.context = this.getAttribute("context") === "deck" ? "deck" : "site";
    this.tokens = data.tokens.filter((token) => token[this.context]);
    this.roles = Object.fromEntries(this.tokens.map((token) => [token.key, token.role]));
    this.file = data.file;
    this.saved = data.theme;
    this.draft = read(sessionStorage, "draft", null) ?? clone(this.saved);
    this.history = [];
    this.render();
    this.applyPreview();
    this.refresh();
  }
  /** @returns {string} */
  get mode() {
    const forced = document.documentElement.style.colorScheme;
    if (forced === "light" || forced === "dark") return forced;
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  render() {
    const root = this.attachShadow({ mode: "open" });
    const supportsPopover = "popover" in HTMLElement.prototype;
    root.innerHTML = `
			<style>${STYLES}</style>
			<button type="button" class="launcher" ${supportsPopover ? 'popovertarget="panel" popovertargetaction="show"' : ""}>${t("theme")}</button>
			<aside class="panel" id="panel" ${supportsPopover ? 'popover="manual"' : "hidden"} aria-labelledby="title">
				<details class="main" open>
					<summary><h2 id="title">${t("theme")}</h2><span class="flag" hidden>${t("unsavedChanges")}</span></summary>
					<div class="body">
						<fieldset class="modes-set">
							<legend>${t("preview")}</legend>
							<div class="modes">
								<label><input type="radio" name="mode" value="light"> ${t("light")}</label>
								<label><input type="radio" name="mode" value="dark"> ${t("dark")}</label>
							</div>
						</fieldset>
						${GROUPS.map((group) => this.fieldset(t(group.legend), group.tokens.filter(([key]) => this.roles[key]).map(([key, label]) => [key, t(label)]))).join("")}
						<details class="advanced" name="theme-panel-section">
							<summary>${t("everyColor")}</summary>
							<div>
								${this.fieldset(t("allTokens"), this.tokens.map((token) => [token.key, token.role]), true)}
							</div>
						</details>
						<menu>
							<li><button type="button" data-action="undo">${t("undo")}</button></li>
							<li><button type="button" data-action="reset">${t("reset")}</button></li>
							<li><button type="button" class="save" data-action="save">${t("save")}</button></li>
							<li><button type="button" data-action="download">${t("download")}</button></li>
						</menu>
						<output class="status" role="status"></output>
					</div>
				</details>
				<button type="button" class="close" aria-label="${t("hideTheThemePanel")}" ${supportsPopover ? 'popovertarget="panel" popovertargetaction="hide"' : ""}>&times;</button>
			</aside>
			<div class="probe" aria-hidden="true"></div>`;
    this.panel = root.querySelector(".panel");
    this.main = root.querySelector(".main");
    this.status = root.querySelector(".status");
    const open = read(localStorage, "open", false);
    const expanded = read(localStorage, "expanded", true);
    this.main.open = expanded;
    if (open) this.show();
    if (!supportsPopover) {
      root.querySelector(".launcher").addEventListener("click", () => this.show());
      root.querySelector(".close").addEventListener("click", () => this.hide());
    }
    const launcher = root.querySelector(".launcher");
    this.panel.addEventListener("toggle", (event) => {
      launcher.hidden = event.newState === "open";
      write(localStorage, "open", event.newState === "open");
    });
    this.main.addEventListener("toggle", () => write(localStorage, "expanded", this.main.open));
    this.panel.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && this.main.open) {
        event.preventDefault();
        this.main.open = false;
        this.main.querySelector("summary").focus();
      }
    });
    for (const radio of root.querySelectorAll('input[name="mode"]')) {
      radio.checked = radio.value === this.mode;
      radio.addEventListener("change", () => {
        document.documentElement.style.colorScheme = radio.value;
        this.refresh();
      });
    }
    root.addEventListener("input", (event) => {
      const input = event.target;
      if (!input.dataset.key) return;
      if (input.type === "color") this.set(input.dataset.key, input.value);
    });
    root.addEventListener("change", (event) => {
      const input = event.target;
      if (input.type !== "text") return;
      if (!input.dataset.key) return;
      const value = input.value.trim();
      input.setCustomValidity(CSS.supports("color", value) ? "" : t("notACssColor"));
      if (input.checkValidity()) this.set(input.dataset.key, value);
      else input.reportValidity();
    });
    root.addEventListener("click", (event) => {
      const action = event.target.closest("[data-action]")?.dataset.action;
      if (action) this[action](event.target.closest("[data-action]"));
    });
  }
  /**
   * @param {string} legend
   * @param {[string, string][]} tokens key and label
   * @param {boolean} [roles] label rows by token name and show the role
   */
  fieldset(legend, tokens, roles = false) {
    const rows = tokens.map(([key, label]) => {
      const id = `${roles ? "all" : "main"}-${key}`;
      const name = roles ? `--color-${key}` : label;
      return `<div class="row">
				<label for="${id}">${name}</label>
				<input type="color" id="${id}" data-key="${key}" title="${this.roles[key]}">
				<input type="text" data-key="${key}" aria-label="${t("cssValue", { name })}" spellcheck="false" autocomplete="off">
				${roles ? `<span class="role">${label}</span>` : `<output for="${id}" data-contrast="${key}"></output>`}
			</div>`;
    });
    return `<fieldset><legend>${legend}</legend>${rows.join("")}</fieldset>`;
  }
  show() {
    if (this.panel.showPopover) this.panel.showPopover();
    else this.panel.hidden = false;
    this.shadowRoot.querySelector(".launcher").hidden = true;
    write(localStorage, "open", true);
  }
  hide() {
    if (this.panel.hidePopover) this.panel.hidePopover();
    else this.panel.hidden = true;
    this.shadowRoot.querySelector(".launcher").hidden = false;
    write(localStorage, "open", false);
  }
  /** The scope a key is edited in: this context's section if it already holds the key, else the top level. */
  scope(key) {
    return this.draft[this.context] && key in this.draft[this.context] ? this.draft[this.context] : this.draft;
  }
  /** The resolved RGBA of a CSS color in one mode. */
  resolve(value, mode) {
    const probe = this.shadowRoot.querySelector(".probe");
    probe.style.colorScheme = mode;
    probe.style.color = "transparent";
    probe.style.color = value;
    const canvas = this.canvas ??= new OffscreenCanvas(1, 1);
    const context = this.context2d ??= canvas.getContext("2d", { willReadFrequently: true });
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = getComputedStyle(probe).color;
    context.fillRect(0, 0, 1, 1);
    return [...context.getImageData(0, 0, 1, 1).data];
  }
  /** Set one token for the previewed mode, keeping the other mode as it currently looks. */
  set(key, value) {
    this.remember();
    const scope = this.scope(key);
    const other = this.mode === "light" ? "dark" : "light";
    const current = scope[key];
    const otherValue = current && typeof current === "object" ? current[other] : hex(this.resolve(`var(--color-${key})`, other));
    scope[key] = this.mode === "light" ? { light: value, dark: otherValue } : { light: otherValue, dark: value };
    this.changed();
  }
  remember() {
    this.history.push(clone(this.draft));
  }
  undo() {
    if (!this.history.length) return;
    this.draft = this.history.pop();
    this.changed();
  }
  reset() {
    this.remember();
    this.draft = clone(this.saved);
    this.changed();
    this.say(t("backToTheSaved"));
  }
  changed() {
    write(sessionStorage, "draft", this.dirty ? this.draft : void 0);
    this.applyPreview();
    this.refresh();
  }
  get dirty() {
    return JSON.stringify(this.draft) !== JSON.stringify(this.saved);
  }
  /** Write the draft onto the page as inline custom properties. */
  applyPreview() {
    const style = document.documentElement.style;
    for (const token of this.tokens) {
      const value = this.draft[this.context]?.[token.key] ?? this.draft[token.key];
      if (value === void 0) style.removeProperty(`--color-${token.key}`);
      else style.setProperty(`--color-${token.key}`, toCss(value));
    }
  }
  /** Update every input, contrast result and button to match the draft and the previewed mode. */
  refresh() {
    const root = this.shadowRoot;
    const mode = this.mode;
    for (const radio of root.querySelectorAll('input[name="mode"]')) radio.checked = radio.value === mode;
    for (const input of root.querySelectorAll("input[data-key]")) {
      const key = input.dataset.key;
      const rgba = this.resolve(`var(--color-${key})`, mode);
      if (input.type === "color") input.value = hex(rgba);
      else if (input !== root.activeElement) {
        const value = this.scope(key)[key];
        input.value = value === void 0 ? rgba[3] === 255 ? hex(rgba) : `rgb(${rgba.slice(0, 3).join(" ")} / ${(rgba[3] / 255).toFixed(2)})` : typeof value === "string" ? value : value[mode];
        input.setCustomValidity("");
      }
    }
    for (const output of root.querySelectorAll("output[data-contrast]")) {
      const pair = CONTRAST.find(([text2]) => text2 === output.dataset.contrast);
      if (!pair || !this.roles[pair[1]]) {
        output.textContent = "";
        continue;
      }
      const [text, background, minimum] = pair;
      const back = over(this.resolve(`var(--color-${background})`, mode), [255, 255, 255]);
      const value = ratio(over(this.resolve(`var(--color-${text})`, mode), back), back);
      const pass = value >= minimum;
      output.dataset.pass = String(pass);
      output.textContent = t("contrast", { ratio: value.toFixed(1), ground: background === "page" ? t("thePage") : t("theBrandColor"), verdict: pass ? t("passes") : t("below", { minimum }) });
    }
    root.querySelector('[data-action="undo"]').disabled = !this.history.length;
    root.querySelector('[data-action="reset"]').disabled = !this.dirty;
    root.querySelector(".flag").hidden = !this.dirty;
  }
  async save() {
    this.say(t("saving"));
    try {
      const response = await fetch(ENDPOINT, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(this.draft) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      this.saved = clone(this.draft);
      this.history = [];
      write(sessionStorage, "draft", void 0);
      this.refresh();
      this.say(t("savedToThe", { file: result.file }));
    } catch (error) {
      this.say(t("notSaved", { message: error.message }));
    }
  }
  download() {
    const blob = new Blob([`${JSON.stringify(this.draft, null, "	")}
`], { type: "application/json" });
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "theme.json" });
    link.click();
    URL.revokeObjectURL(link.href);
    this.say(t("downloadedPutItIn", { folder: this.file.replace(/theme\.json$/, "") }));
  }
  say(message) {
    this.status.textContent = message;
  }
};
if (!customElements.get("theme-panel")) customElements.define("theme-panel", ThemePanel);
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiYXNzZXRzL3NjcmlwdHMvdGhlbWUtcGFuZWwuanMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbIi8qKlxuICogRGV2LW9ubHkgdGhlbWUgcGFuZWw6IHByZXZpZXcgY29sb3IgdG9rZW5zIG9uIHRoZSBsaXZlIHBhZ2UgYW5kIHNhdmUgdGhlbSB0b1xuICogYF9kYXRhL3RoZW1lLmpzb25gIHRocm91Z2ggdGhlIGRldiBzZXJ2ZXIuIFNlZSBkb2NzL3RoZW1lLXBhbmVsLm1kLlxuICovXG5cbmNvbnN0IEVORFBPSU5UID0gXCIvLmNvdXJzZS1raXQvdGhlbWVcIjtcblxuLyoqIGB0KFwiY3NzVmFsdWVcIiwgeyBuYW1lOiBcIlBhZ2VcIiB9KWA6IGEgYHRoZW1lUGFuZWxgIHN0cmluZyB3aXRoIGl0cyBge25hbWV9YCBwbGFjZWhvbGRlcnMgZmlsbGVkLiAqL1xuY29uc3QgdCA9IChrZXksIHZhcnMgPSB7fSkgPT4gd2luZG93LmNrQ29weS50KFwidGhlbWVQYW5lbFwiLCBrZXksIHZhcnMpO1xuY29uc3QgU1RPUkUgPSBcImNvdXJzZS1raXQ6dGhlbWUtcGFuZWxcIjtcblxuLyoqIFBsYWluLWxhbmd1YWdlIGdyb3VwcyBmb3IgdGhlIG1vc3QgdXNlZCB0b2tlbnM7IGV2ZXJ5IHRva2VuIGlzIGFsc28gdW5kZXIgXCJFdmVyeSBjb2xvclwiLiAqL1xuY29uc3QgR1JPVVBTID0gW1xuXHR7IGxlZ2VuZDogXCJicmFuZFwiLCB0b2tlbnM6IFtbXCJhY2NlbnRcIiwgXCJicmFuZENvbG9yXCJdLCBbXCJhY2NlbnQtdGV4dFwiLCBcImJyYW5kQ29sb3JGb3JUZXh0XCJdLCBbXCJvbi1hY2NlbnRcIiwgXCJ0ZXh0T25CcmFuZENvbG9yXCJdLCBbXCJhY2NlbnQtc2Vjb25kYXJ5XCIsIFwid2F5ZmluZGluZ0NvbG9yXCJdLCBbXCJvbi1hY2NlbnQtc2Vjb25kYXJ5XCIsIFwidGV4dE9uV2F5ZmluZGluZ0NvbG9yXCJdXSB9LFxuXHR7IGxlZ2VuZDogXCJwYWdlXCIsIHRva2VuczogW1tcInBhZ2VcIiwgXCJwYWdlQmFja2dyb3VuZFwiXSwgW1wic3VyZmFjZVwiLCBcImNhcmRzQW5kUGFuZWxzXCJdLCBbXCJib3JkZXJcIiwgXCJsaW5lc0FuZEJvcmRlcnNcIl1dIH0sXG5cdHsgbGVnZW5kOiBcInRleHRcIiwgdG9rZW5zOiBbW1widGV4dFwiLCBcImJvZHlUZXh0XCJdLCBbXCJ0ZXh0LW11dGVkXCIsIFwic2Vjb25kYXJ5VGV4dFwiXSwgW1wibGlua1wiLCBcImxpbmtzXCJdXSB9LFxuXTtcblxuLyoqIFRleHQgYW5kIGJhY2tncm91bmQgcGFpcnMgd2hvc2UgY29udHJhc3QgaXMgcmVwb3J0ZWQsIHNob3duIGJlc2lkZSB0aGUgZmlyc3QgdG9rZW4uICovXG5jb25zdCBDT05UUkFTVCA9IFtcblx0W1widGV4dFwiLCBcInBhZ2VcIiwgNC41XSxcblx0W1widGV4dC1tdXRlZFwiLCBcInBhZ2VcIiwgNC41XSxcblx0W1wiYWNjZW50LXRleHRcIiwgXCJwYWdlXCIsIDQuNV0sXG5cdFtcImxpbmtcIiwgXCJwYWdlXCIsIDQuNV0sXG5cdFtcIm9uLWFjY2VudFwiLCBcImFjY2VudFwiLCA0LjVdLFxuXTtcblxuY29uc3QgcmVhZCA9IChzdG9yYWdlLCBrZXksIGZhbGxiYWNrKSA9PiB7XG5cdHRyeSB7XG5cdFx0Y29uc3QgdmFsdWUgPSBzdG9yYWdlLmdldEl0ZW0oYCR7U1RPUkV9OiR7a2V5fWApO1xuXHRcdHJldHVybiB2YWx1ZSA9PT0gbnVsbCA/IGZhbGxiYWNrIDogSlNPTi5wYXJzZSh2YWx1ZSk7XG5cdH0gY2F0Y2gge1xuXHRcdHJldHVybiBmYWxsYmFjaztcblx0fVxufTtcbmNvbnN0IHdyaXRlID0gKHN0b3JhZ2UsIGtleSwgdmFsdWUpID0+IHtcblx0dHJ5IHtcblx0XHRpZiAodmFsdWUgPT09IHVuZGVmaW5lZCkgc3RvcmFnZS5yZW1vdmVJdGVtKGAke1NUT1JFfToke2tleX1gKTtcblx0XHRlbHNlIHN0b3JhZ2Uuc2V0SXRlbShgJHtTVE9SRX06JHtrZXl9YCwgSlNPTi5zdHJpbmdpZnkodmFsdWUpKTtcblx0fSBjYXRjaCB7XG5cdFx0Ly8gc3RvcmFnZSBibG9ja2VkOiB0aGUgcGFuZWwgc3RpbGwgd29ya3MsIGl0IGp1c3QgZm9yZ2V0cy5cblx0fVxufTtcblxuLyoqIEBwYXJhbSB7dW5rbm93bn0gdmFsdWUgYSBjb2xvciBvciB7IGxpZ2h0LCBkYXJrIH0gKi9cbmNvbnN0IHRvQ3NzID0gKHZhbHVlKSA9PiAodHlwZW9mIHZhbHVlID09PSBcInN0cmluZ1wiID8gdmFsdWUgOiBgbGlnaHQtZGFyaygke3ZhbHVlLmxpZ2h0fSwgJHt2YWx1ZS5kYXJrfSlgKTtcbmNvbnN0IGNsb25lID0gKHZhbHVlKSA9PiBzdHJ1Y3R1cmVkQ2xvbmUodmFsdWUpO1xuY29uc3QgaGV4ID0gKFtyLCBnLCBiXSkgPT4gYCMke1tyLCBnLCBiXS5tYXAoKG4pID0+IG4udG9TdHJpbmcoMTYpLnBhZFN0YXJ0KDIsIFwiMFwiKSkuam9pbihcIlwiKX1gO1xuXG4vKiogV0NBRyByZWxhdGl2ZSBsdW1pbmFuY2Ugb2YgOC1iaXQgc1JHQi4gKi9cbmNvbnN0IGx1bWluYW5jZSA9IChbciwgZywgYl0pID0+IHtcblx0Y29uc3QgY2hhbm5lbCA9IChjKSA9PiB7XG5cdFx0Y29uc3QgcyA9IGMgLyAyNTU7XG5cdFx0cmV0dXJuIHMgPD0gMC4wMzkyOCA/IHMgLyAxMi45MiA6ICgocyArIDAuMDU1KSAvIDEuMDU1KSAqKiAyLjQ7XG5cdH07XG5cdHJldHVybiAwLjIxMjYgKiBjaGFubmVsKHIpICsgMC43MTUyICogY2hhbm5lbChnKSArIDAuMDcyMiAqIGNoYW5uZWwoYik7XG59O1xuY29uc3QgcmF0aW8gPSAoYSwgYikgPT4ge1xuXHRjb25zdCBbaGksIGxvXSA9IFtsdW1pbmFuY2UoYSksIGx1bWluYW5jZShiKV0uc29ydCgoeCwgeSkgPT4geSAtIHgpO1xuXHRyZXR1cm4gKGhpICsgMC4wNSkgLyAobG8gKyAwLjA1KTtcbn07XG4vKiogQSB0cmFuc2x1Y2VudCBjb2xvciBwYWludGVkIG92ZXIgYW4gb3BhcXVlIG9uZS4gKi9cbmNvbnN0IG92ZXIgPSAoW3IsIGcsIGIsIGFdLCBbYnIsIGJnLCBiYl0pID0+IHtcblx0Y29uc3QgdCA9IGEgLyAyNTU7XG5cdHJldHVybiBbTWF0aC5yb3VuZChyICogdCArIGJyICogKDEgLSB0KSksIE1hdGgucm91bmQoZyAqIHQgKyBiZyAqICgxIC0gdCkpLCBNYXRoLnJvdW5kKGIgKiB0ICsgYmIgKiAoMSAtIHQpKSwgMjU1XTtcbn07XG5cbmNvbnN0IFNUWUxFUyA9IGBcbjpob3N0IHtcblx0YWxsOiBpbml0aWFsO1xuXHRjb2xvci1zY2hlbWU6IGxpZ2h0IGRhcms7XG5cdC0tdHAtYmc6IGxpZ2h0LWRhcmsoI2ZmZiwgIzFkMWYyNyk7XG5cdC0tdHAtdGV4dDogbGlnaHQtZGFyaygjMWQxZjI3LCAjZWNlZWY0KTtcblx0LS10cC1tdXRlZDogbGlnaHQtZGFyaygjNTU1YjZlLCAjYTlhZWMwKTtcblx0LS10cC1saW5lOiBsaWdodC1kYXJrKCNjNGM4ZDQsICM0NTQ5NTkpO1xuXHQtLXRwLWZvY3VzOiBsaWdodC1kYXJrKCMwYjU3ZDAsICM4YWI0ZjgpO1xuXHQtLXRwLWdvb2Q6IGxpZ2h0LWRhcmsoIzFkNmIzYywgIzg2ZDdhNCk7XG5cdC0tdHAtYmFkOiBsaWdodC1kYXJrKCNhMzI2MWEsICNmZjlkOGYpO1xuXHQtLXRwLWdhcDogMC43NXJlbTtcblx0Zm9udDogMC44NzVyZW0vMS40NSBzeXN0ZW0tdWksIHNhbnMtc2VyaWY7XG59XG5cbiogeyBib3gtc2l6aW5nOiBib3JkZXItYm94OyB9XG5cbjpmb2N1cy12aXNpYmxlIHtcblx0b3V0bGluZTogMnB4IHNvbGlkIHZhcigtLXRwLWZvY3VzKTtcblx0b3V0bGluZS1vZmZzZXQ6IDJweDtcbn1cblxuYnV0dG9uLCBpbnB1dCwgc2VsZWN0IHsgZm9udDogaW5oZXJpdDsgY29sb3I6IGluaGVyaXQ7IH1cblxuYnV0dG9uIHtcblx0bWluLWJsb2NrLXNpemU6IDJyZW07XG5cdG1pbi1pbmxpbmUtc2l6ZTogMnJlbTtcblx0cGFkZGluZy1pbmxpbmU6IDAuNzVyZW07XG5cdGJvcmRlcjogMXB4IHNvbGlkIHZhcigtLXRwLWxpbmUpO1xuXHRib3JkZXItcmFkaXVzOiAwLjM3NXJlbTtcblx0YmFja2dyb3VuZDogdmFyKC0tdHAtYmcpO1xuXHRjdXJzb3I6IHBvaW50ZXI7XG59XG5cbmJ1dHRvbjpkaXNhYmxlZCB7IG9wYWNpdHk6IDAuNTsgY3Vyc29yOiBub3QtYWxsb3dlZDsgfVxuXG5baGlkZGVuXSB7IGRpc3BsYXk6IG5vbmUgIWltcG9ydGFudDsgfVxuXG4ubGF1bmNoZXIge1xuXHRwb3NpdGlvbjogZml4ZWQ7XG5cdGluc2V0LWlubGluZS1lbmQ6IDA7XG5cdGluc2V0LWJsb2NrLXN0YXJ0OiA1MCU7XG5cdHRyYW5zbGF0ZTogMCAtNTAlO1xuXHR6LWluZGV4OiAyMTQ3NDgzNjQ2O1xuXHR3cml0aW5nLW1vZGU6IHZlcnRpY2FsLXJsO1xuXHRwYWRkaW5nOiAwLjc1cmVtIDAuNHJlbTtcblx0Ym9yZGVyLWlubGluZS1lbmQ6IDA7XG5cdGJvcmRlci1zdGFydC1lbmQtcmFkaXVzOiAwO1xuXHRib3JkZXItZW5kLWVuZC1yYWRpdXM6IDA7XG5cdGNvbG9yOiB2YXIoLS10cC10ZXh0KTtcblx0Ym94LXNoYWRvdzogMCAycHggOHB4IHJnYigwIDAgMCAvIDIwJSk7XG59XG5cbi5wYW5lbCB7XG5cdHBvc2l0aW9uOiBmaXhlZDtcblx0aW5zZXQ6IGF1dG87XG5cdGluc2V0LWlubGluZS1lbmQ6IHZhcigtLXRwLWdhcCk7XG5cdGluc2V0LWJsb2NrLXN0YXJ0OiA1MCU7XG5cdHRyYW5zbGF0ZTogMCAtNTAlO1xuXHRtYXJnaW46IDA7XG5cdHotaW5kZXg6IDIxNDc0ODM2NDc7XG5cdGlubGluZS1zaXplOiBtaW4oMjJyZW0sIDEwMHZ3IC0gMiAqIHZhcigtLXRwLWdhcCkpO1xuXHRtYXgtYmxvY2stc2l6ZTogY2FsYygxMDBkdmggLSAyICogdmFyKC0tdHAtZ2FwKSk7XG5cdG92ZXJmbG93OiBhdXRvO1xuXHRvdmVyc2Nyb2xsLWJlaGF2aW9yOiBjb250YWluO1xuXHRzY3JvbGxiYXItZ3V0dGVyOiBzdGFibGU7XG5cdHBhZGRpbmc6IDA7XG5cdGJvcmRlcjogMXB4IHNvbGlkIHZhcigtLXRwLWxpbmUpO1xuXHRib3JkZXItcmFkaXVzOiAwLjVyZW07XG5cdGJhY2tncm91bmQ6IHZhcigtLXRwLWJnKTtcblx0Y29sb3I6IHZhcigtLXRwLXRleHQpO1xuXHRib3gtc2hhZG93OiAwIDhweCAyOHB4IHJnYigwIDAgMCAvIDI1JSk7XG5cdGNvbnRhaW5lci10eXBlOiBpbmxpbmUtc2l6ZTtcblxuXHRvcGFjaXR5OiAxO1xuXHR0cmFuc2Zvcm06IG5vbmU7XG5cdHRyYW5zaXRpb24tcHJvcGVydHk6IG9wYWNpdHksIHRyYW5zZm9ybSwgZGlzcGxheSwgb3ZlcmxheTtcblx0dHJhbnNpdGlvbi1kdXJhdGlvbjogMC4ycztcblx0dHJhbnNpdGlvbi10aW1pbmctZnVuY3Rpb246IGVhc2Utb3V0O1xuXHR0cmFuc2l0aW9uLWJlaGF2aW9yOiBhbGxvdy1kaXNjcmV0ZTtcbn1cblxuLnBhbmVsOm5vdChbcG9wb3Zlcl0pIHsgZGlzcGxheTogYmxvY2s7IH1cblxuLnBhbmVsOnBvcG92ZXItb3BlbiB7XG5cdEBzdGFydGluZy1zdHlsZSB7XG5cdFx0b3BhY2l0eTogMDtcblx0XHR0cmFuc2Zvcm06IHRyYW5zbGF0ZVgoMXJlbSk7XG5cdH1cbn1cblxuLnBhbmVsW3BvcG92ZXJdOm5vdCg6cG9wb3Zlci1vcGVuKSB7XG5cdG9wYWNpdHk6IDA7XG5cdHRyYW5zZm9ybTogdHJhbnNsYXRlWCgxcmVtKTtcbn1cblxuQG1lZGlhICh3aWR0aCA8IDQwcmVtKSB7XG5cdC5wYW5lbCB7XG5cdFx0aW5zZXQtaW5saW5lOiAwO1xuXHRcdGluc2V0LWJsb2NrOiBhdXRvIDA7XG5cdFx0dHJhbnNsYXRlOiBub25lO1xuXHRcdGlubGluZS1zaXplOiAxMDAlO1xuXHRcdG1heC1ibG9jay1zaXplOiA3MGR2aDtcblx0XHRib3JkZXItZW5kLXN0YXJ0LXJhZGl1czogMDtcblx0XHRib3JkZXItZW5kLWVuZC1yYWRpdXM6IDA7XG5cdFx0cGFkZGluZy1ibG9jay1lbmQ6IGVudihzYWZlLWFyZWEtaW5zZXQtYm90dG9tKTtcblx0fVxufVxuXG4ubWFpbiA+IHN1bW1hcnkge1xuXHRwb3NpdGlvbjogc3RpY2t5O1xuXHRpbnNldC1ibG9jay1zdGFydDogMDtcblx0ei1pbmRleDogMTtcblx0ZGlzcGxheTogZmxleDtcblx0YWxpZ24taXRlbXM6IGNlbnRlcjtcblx0Z2FwOiAwLjVyZW07XG5cdHBhZGRpbmctYmxvY2s6IDAuNXJlbTtcblx0cGFkZGluZy1pbmxpbmU6IDAuNzVyZW0gM3JlbTtcblx0YmFja2dyb3VuZDogdmFyKC0tdHAtYmcpO1xuXHRib3JkZXItYmxvY2stZW5kOiAxcHggc29saWQgdmFyKC0tdHAtbGluZSk7XG5cdGN1cnNvcjogcG9pbnRlcjtcbn1cblxuLm1haW46bm90KFtvcGVuXSkgPiBzdW1tYXJ5IHsgYm9yZGVyLWJsb2NrLWVuZDogMDsgfVxuXG5oMiB7IG1hcmdpbjogMDsgZm9udC1zaXplOiAxcmVtOyB9XG5cbi5mbGFnIHsgZm9udC1zaXplOiAwLjc1cmVtOyBjb2xvcjogdmFyKC0tdHAtbXV0ZWQpOyB9XG5cbi5jbG9zZSB7XG5cdHBvc2l0aW9uOiBhYnNvbHV0ZTtcblx0aW5zZXQtYmxvY2stc3RhcnQ6IDAuMzc1cmVtO1xuXHRpbnNldC1pbmxpbmUtZW5kOiAwLjM3NXJlbTtcblx0ei1pbmRleDogMjtcblx0cGFkZGluZzogMDtcbn1cblxuLmJvZHkge1xuXHRkaXNwbGF5OiBncmlkO1xuXHRnYXA6IDAuNzVyZW07XG5cdHBhZGRpbmc6IDAuNzVyZW07XG59XG5cbmZpZWxkc2V0IHtcblx0bWFyZ2luOiAwO1xuXHRwYWRkaW5nOiAwLjVyZW0gMC43NXJlbSAwLjc1cmVtO1xuXHRib3JkZXI6IDFweCBzb2xpZCB2YXIoLS10cC1saW5lKTtcblx0Ym9yZGVyLXJhZGl1czogMC4zNzVyZW07XG5cdGRpc3BsYXk6IGdyaWQ7XG5cdGdhcDogMC41cmVtO1xufVxuXG5sZWdlbmQgeyBwYWRkaW5nLWlubGluZTogMC4yNXJlbTsgZm9udC13ZWlnaHQ6IDYwMDsgfVxuXG4ubW9kZXMgeyBkaXNwbGF5OiBmbGV4OyBnYXA6IDFyZW07IH1cblxuLnJvdyB7XG5cdGRpc3BsYXk6IGdyaWQ7XG5cdGdyaWQtdGVtcGxhdGUtY29sdW1uczogMi4yNXJlbSAxZnI7XG5cdGdyaWQtdGVtcGxhdGUtYXJlYXM6IFwic3dhdGNoIGxhYmVsXCIgXCJzd2F0Y2ggdmFsdWVcIiBcIi4gY29udHJhc3RcIjtcblx0Y29sdW1uLWdhcDogMC41cmVtO1xuXHRhbGlnbi1pdGVtczogY2VudGVyO1xufVxuXG4ucm93IGxhYmVsIHsgZ3JpZC1hcmVhOiBsYWJlbDsgfVxuLnJvdyBpbnB1dFt0eXBlPVwiY29sb3JcIl0ge1xuXHRncmlkLWFyZWE6IHN3YXRjaDtcblx0aW5saW5lLXNpemU6IDIuMjVyZW07XG5cdGJsb2NrLXNpemU6IDIuMjVyZW07XG5cdHBhZGRpbmc6IDA7XG5cdGJvcmRlcjogMXB4IHNvbGlkIHZhcigtLXRwLWxpbmUpO1xuXHRib3JkZXItcmFkaXVzOiAwLjM3NXJlbTtcblx0YmFja2dyb3VuZDogbm9uZTtcblx0Zm9yY2VkLWNvbG9yLWFkanVzdDogbm9uZTtcbn1cbi5yb3cgaW5wdXRbdHlwZT1cInRleHRcIl0ge1xuXHRncmlkLWFyZWE6IHZhbHVlO1xuXHRpbmxpbmUtc2l6ZTogMTAwJTtcblx0bWluLWJsb2NrLXNpemU6IDEuNzVyZW07XG5cdHBhZGRpbmctaW5saW5lOiAwLjM3NXJlbTtcblx0Ym9yZGVyOiAxcHggc29saWQgdmFyKC0tdHAtbGluZSk7XG5cdGJvcmRlci1yYWRpdXM6IDAuMjVyZW07XG5cdGJhY2tncm91bmQ6IHZhcigtLXRwLWJnKTtcblx0Zm9udC1mYW1pbHk6IHVpLW1vbm9zcGFjZSwgbW9ub3NwYWNlO1xuXHRmb250LXNpemU6IDAuODEyNXJlbTtcbn1cbi5yb3cgaW5wdXRbdHlwZT1cInRleHRcIl06dXNlci1pbnZhbGlkIHsgYm9yZGVyLWNvbG9yOiB2YXIoLS10cC1iYWQpOyB9XG4ucm93IG91dHB1dCB7IGdyaWQtYXJlYTogY29udHJhc3Q7IGZvbnQtc2l6ZTogMC43NXJlbTsgfVxuLnJvdyBvdXRwdXRbZGF0YS1wYXNzPVwidHJ1ZVwiXSB7IGNvbG9yOiB2YXIoLS10cC1nb29kKTsgfVxuLnJvdyBvdXRwdXRbZGF0YS1wYXNzPVwiZmFsc2VcIl0geyBjb2xvcjogdmFyKC0tdHAtYmFkKTsgfVxuLnJvbGUgeyBncmlkLWNvbHVtbjogMjsgZm9udC1zaXplOiAwLjc1cmVtOyBjb2xvcjogdmFyKC0tdHAtbXV0ZWQpOyB9XG5cbi5hZHZhbmNlZCA+IHN1bW1hcnkgeyBjdXJzb3I6IHBvaW50ZXI7IGZvbnQtd2VpZ2h0OiA2MDA7IH1cbi5hZHZhbmNlZFtvcGVuXSA+IHN1bW1hcnkgeyBtYXJnaW4tYmxvY2stZW5kOiAwLjVyZW07IH1cbi5hZHZhbmNlZCA+IGRpdiB7IGRpc3BsYXk6IGdyaWQ7IGdhcDogMC43NXJlbTsgfVxuXG5tZW51IHtcblx0ZGlzcGxheTogZmxleDtcblx0ZmxleC13cmFwOiB3cmFwO1xuXHRnYXA6IDAuNXJlbTtcblx0bWFyZ2luOiAwO1xuXHRwYWRkaW5nOiAwO1xuXHRsaXN0LXN0eWxlOiBub25lO1xufVxuXG4uc2F2ZSB7IGZvbnQtd2VpZ2h0OiA2MDA7IH1cblxuLnN0YXR1cyB7IG1pbi1ibG9jay1zaXplOiAxLjI1cmVtOyBmb250LXNpemU6IDAuODEyNXJlbTsgfVxuXG4ucHJvYmUgeyBwb3NpdGlvbjogYWJzb2x1dGU7IGlubGluZS1zaXplOiAwOyBibG9jay1zaXplOiAwOyBvdmVyZmxvdzogaGlkZGVuOyB9XG5cbkBjb250YWluZXIgKGlubGluZS1zaXplIDwgMTZyZW0pIHtcblx0LnJvdyB7IGdyaWQtdGVtcGxhdGUtY29sdW1uczogMWZyOyBncmlkLXRlbXBsYXRlLWFyZWFzOiBcImxhYmVsXCIgXCJzd2F0Y2hcIiBcInZhbHVlXCIgXCJjb250cmFzdFwiOyB9XG5cdC5yb2xlIHsgZ3JpZC1jb2x1bW46IDE7IH1cbn1cblxuQHN1cHBvcnRzIChpbnRlcnBvbGF0ZS1zaXplOiBhbGxvdy1rZXl3b3Jkcykge1xuXHQ6aG9zdCB7IGludGVycG9sYXRlLXNpemU6IGFsbG93LWtleXdvcmRzOyB9XG5cdC5tYWluOjpkZXRhaWxzLWNvbnRlbnQge1xuXHRcdGJsb2NrLXNpemU6IDA7XG5cdFx0b3ZlcmZsb3c6IGNsaXA7XG5cdFx0dHJhbnNpdGlvbjogYmxvY2stc2l6ZSAwLjJzIGVhc2Utb3V0LCBjb250ZW50LXZpc2liaWxpdHkgMC4ycztcblx0XHR0cmFuc2l0aW9uLWJlaGF2aW9yOiBhbGxvdy1kaXNjcmV0ZTtcblx0fVxuXHQubWFpbltvcGVuXTo6ZGV0YWlscy1jb250ZW50IHsgYmxvY2stc2l6ZTogYXV0bzsgfVxufVxuXG5AbWVkaWEgKHByZWZlcnMtcmVkdWNlZC1tb3Rpb246IHJlZHVjZSkge1xuXHQucGFuZWwsIC5wYW5lbDpwb3BvdmVyLW9wZW4sIC5wYW5lbFtwb3BvdmVyXTpub3QoOnBvcG92ZXItb3BlbikgeyB0cmFuc2Zvcm06IG5vbmU7IHRyYW5zaXRpb24tZHVyYXRpb246IDAuMDFzOyB9XG5cdC5tYWluOjpkZXRhaWxzLWNvbnRlbnQgeyB0cmFuc2l0aW9uOiBub25lOyB9XG59XG5gO1xuXG5jbGFzcyBUaGVtZVBhbmVsIGV4dGVuZHMgSFRNTEVsZW1lbnQge1xuXHRhc3luYyBjb25uZWN0ZWRDYWxsYmFjaygpIHtcblx0XHRpZiAodGhpcy5zaGFkb3dSb290KSByZXR1cm47XG5cdFx0bGV0IGRhdGE7XG5cdFx0dHJ5IHtcblx0XHRcdGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgZmV0Y2goRU5EUE9JTlQsIHsgY2FjaGU6IFwibm8tc3RvcmVcIiB9KTtcblx0XHRcdGlmICghcmVzcG9uc2Uub2spIHRocm93IG5ldyBFcnJvcihTdHJpbmcocmVzcG9uc2Uuc3RhdHVzKSk7XG5cdFx0XHRkYXRhID0gYXdhaXQgcmVzcG9uc2UuanNvbigpO1xuXHRcdH0gY2F0Y2gge1xuXHRcdFx0Ly8gTm8gZGV2IHNlcnZlciBlbmRwb2ludCAoYSBzdGF0aWMgYnVpbGQpOiB0aGVyZSBpcyBub3RoaW5nIHRvIHNhdmUgdG8uXG5cdFx0XHR0aGlzLnJlbW92ZSgpO1xuXHRcdFx0cmV0dXJuO1xuXHRcdH1cblx0XHR0aGlzLmNvbnRleHQgPSB0aGlzLmdldEF0dHJpYnV0ZShcImNvbnRleHRcIikgPT09IFwiZGVja1wiID8gXCJkZWNrXCIgOiBcInNpdGVcIjtcblx0XHR0aGlzLnRva2VucyA9IGRhdGEudG9rZW5zLmZpbHRlcigodG9rZW4pID0+IHRva2VuW3RoaXMuY29udGV4dF0pO1xuXHRcdHRoaXMucm9sZXMgPSBPYmplY3QuZnJvbUVudHJpZXModGhpcy50b2tlbnMubWFwKCh0b2tlbikgPT4gW3Rva2VuLmtleSwgdG9rZW4ucm9sZV0pKTtcblx0XHR0aGlzLmZpbGUgPSBkYXRhLmZpbGU7XG5cdFx0dGhpcy5zYXZlZCA9IGRhdGEudGhlbWU7XG5cdFx0dGhpcy5kcmFmdCA9IHJlYWQoc2Vzc2lvblN0b3JhZ2UsIFwiZHJhZnRcIiwgbnVsbCkgPz8gY2xvbmUodGhpcy5zYXZlZCk7XG5cdFx0dGhpcy5oaXN0b3J5ID0gW107XG5cdFx0dGhpcy5yZW5kZXIoKTtcblx0XHR0aGlzLmFwcGx5UHJldmlldygpO1xuXHRcdHRoaXMucmVmcmVzaCgpO1xuXHR9XG5cblx0LyoqIEByZXR1cm5zIHtzdHJpbmd9ICovXG5cdGdldCBtb2RlKCkge1xuXHRcdGNvbnN0IGZvcmNlZCA9IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5zdHlsZS5jb2xvclNjaGVtZTtcblx0XHRpZiAoZm9yY2VkID09PSBcImxpZ2h0XCIgfHwgZm9yY2VkID09PSBcImRhcmtcIikgcmV0dXJuIGZvcmNlZDtcblx0XHRyZXR1cm4gbWF0Y2hNZWRpYShcIihwcmVmZXJzLWNvbG9yLXNjaGVtZTogZGFyaylcIikubWF0Y2hlcyA/IFwiZGFya1wiIDogXCJsaWdodFwiO1xuXHR9XG5cblx0cmVuZGVyKCkge1xuXHRcdGNvbnN0IHJvb3QgPSB0aGlzLmF0dGFjaFNoYWRvdyh7IG1vZGU6IFwib3BlblwiIH0pO1xuXHRcdGNvbnN0IHN1cHBvcnRzUG9wb3ZlciA9IFwicG9wb3ZlclwiIGluIEhUTUxFbGVtZW50LnByb3RvdHlwZTtcblx0XHRyb290LmlubmVySFRNTCA9IGBcblx0XHRcdDxzdHlsZT4ke1NUWUxFU308L3N0eWxlPlxuXHRcdFx0PGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJsYXVuY2hlclwiICR7c3VwcG9ydHNQb3BvdmVyID8gJ3BvcG92ZXJ0YXJnZXQ9XCJwYW5lbFwiIHBvcG92ZXJ0YXJnZXRhY3Rpb249XCJzaG93XCInIDogXCJcIn0+JHt0KFwidGhlbWVcIil9PC9idXR0b24+XG5cdFx0XHQ8YXNpZGUgY2xhc3M9XCJwYW5lbFwiIGlkPVwicGFuZWxcIiAke3N1cHBvcnRzUG9wb3ZlciA/ICdwb3BvdmVyPVwibWFudWFsXCInIDogXCJoaWRkZW5cIn0gYXJpYS1sYWJlbGxlZGJ5PVwidGl0bGVcIj5cblx0XHRcdFx0PGRldGFpbHMgY2xhc3M9XCJtYWluXCIgb3Blbj5cblx0XHRcdFx0XHQ8c3VtbWFyeT48aDIgaWQ9XCJ0aXRsZVwiPiR7dChcInRoZW1lXCIpfTwvaDI+PHNwYW4gY2xhc3M9XCJmbGFnXCIgaGlkZGVuPiR7dChcInVuc2F2ZWRDaGFuZ2VzXCIpfTwvc3Bhbj48L3N1bW1hcnk+XG5cdFx0XHRcdFx0PGRpdiBjbGFzcz1cImJvZHlcIj5cblx0XHRcdFx0XHRcdDxmaWVsZHNldCBjbGFzcz1cIm1vZGVzLXNldFwiPlxuXHRcdFx0XHRcdFx0XHQ8bGVnZW5kPiR7dChcInByZXZpZXdcIil9PC9sZWdlbmQ+XG5cdFx0XHRcdFx0XHRcdDxkaXYgY2xhc3M9XCJtb2Rlc1wiPlxuXHRcdFx0XHRcdFx0XHRcdDxsYWJlbD48aW5wdXQgdHlwZT1cInJhZGlvXCIgbmFtZT1cIm1vZGVcIiB2YWx1ZT1cImxpZ2h0XCI+ICR7dChcImxpZ2h0XCIpfTwvbGFiZWw+XG5cdFx0XHRcdFx0XHRcdFx0PGxhYmVsPjxpbnB1dCB0eXBlPVwicmFkaW9cIiBuYW1lPVwibW9kZVwiIHZhbHVlPVwiZGFya1wiPiAke3QoXCJkYXJrXCIpfTwvbGFiZWw+XG5cdFx0XHRcdFx0XHRcdDwvZGl2PlxuXHRcdFx0XHRcdFx0PC9maWVsZHNldD5cblx0XHRcdFx0XHRcdCR7R1JPVVBTLm1hcCgoZ3JvdXApID0+IHRoaXMuZmllbGRzZXQodChncm91cC5sZWdlbmQpLCBncm91cC50b2tlbnMuZmlsdGVyKChba2V5XSkgPT4gdGhpcy5yb2xlc1trZXldKS5tYXAoKFtrZXksIGxhYmVsXSkgPT4gW2tleSwgdChsYWJlbCldKSkpLmpvaW4oXCJcIil9XG5cdFx0XHRcdFx0XHQ8ZGV0YWlscyBjbGFzcz1cImFkdmFuY2VkXCIgbmFtZT1cInRoZW1lLXBhbmVsLXNlY3Rpb25cIj5cblx0XHRcdFx0XHRcdFx0PHN1bW1hcnk+JHt0KFwiZXZlcnlDb2xvclwiKX08L3N1bW1hcnk+XG5cdFx0XHRcdFx0XHRcdDxkaXY+XG5cdFx0XHRcdFx0XHRcdFx0JHt0aGlzLmZpZWxkc2V0KHQoXCJhbGxUb2tlbnNcIiksIHRoaXMudG9rZW5zLm1hcCgodG9rZW4pID0+IFt0b2tlbi5rZXksIHRva2VuLnJvbGVdKSwgdHJ1ZSl9XG5cdFx0XHRcdFx0XHRcdDwvZGl2PlxuXHRcdFx0XHRcdFx0PC9kZXRhaWxzPlxuXHRcdFx0XHRcdFx0PG1lbnU+XG5cdFx0XHRcdFx0XHRcdDxsaT48YnV0dG9uIHR5cGU9XCJidXR0b25cIiBkYXRhLWFjdGlvbj1cInVuZG9cIj4ke3QoXCJ1bmRvXCIpfTwvYnV0dG9uPjwvbGk+XG5cdFx0XHRcdFx0XHRcdDxsaT48YnV0dG9uIHR5cGU9XCJidXR0b25cIiBkYXRhLWFjdGlvbj1cInJlc2V0XCI+JHt0KFwicmVzZXRcIil9PC9idXR0b24+PC9saT5cblx0XHRcdFx0XHRcdFx0PGxpPjxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwic2F2ZVwiIGRhdGEtYWN0aW9uPVwic2F2ZVwiPiR7dChcInNhdmVcIil9PC9idXR0b24+PC9saT5cblx0XHRcdFx0XHRcdFx0PGxpPjxidXR0b24gdHlwZT1cImJ1dHRvblwiIGRhdGEtYWN0aW9uPVwiZG93bmxvYWRcIj4ke3QoXCJkb3dubG9hZFwiKX08L2J1dHRvbj48L2xpPlxuXHRcdFx0XHRcdFx0PC9tZW51PlxuXHRcdFx0XHRcdFx0PG91dHB1dCBjbGFzcz1cInN0YXR1c1wiIHJvbGU9XCJzdGF0dXNcIj48L291dHB1dD5cblx0XHRcdFx0XHQ8L2Rpdj5cblx0XHRcdFx0PC9kZXRhaWxzPlxuXHRcdFx0XHQ8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cImNsb3NlXCIgYXJpYS1sYWJlbD1cIiR7dChcImhpZGVUaGVUaGVtZVBhbmVsXCIpfVwiICR7c3VwcG9ydHNQb3BvdmVyID8gJ3BvcG92ZXJ0YXJnZXQ9XCJwYW5lbFwiIHBvcG92ZXJ0YXJnZXRhY3Rpb249XCJoaWRlXCInIDogXCJcIn0+JnRpbWVzOzwvYnV0dG9uPlxuXHRcdFx0PC9hc2lkZT5cblx0XHRcdDxkaXYgY2xhc3M9XCJwcm9iZVwiIGFyaWEtaGlkZGVuPVwidHJ1ZVwiPjwvZGl2PmA7XG5cblx0XHR0aGlzLnBhbmVsID0gcm9vdC5xdWVyeVNlbGVjdG9yKFwiLnBhbmVsXCIpO1xuXHRcdHRoaXMubWFpbiA9IHJvb3QucXVlcnlTZWxlY3RvcihcIi5tYWluXCIpO1xuXHRcdHRoaXMuc3RhdHVzID0gcm9vdC5xdWVyeVNlbGVjdG9yKFwiLnN0YXR1c1wiKTtcblxuXHRcdGNvbnN0IG9wZW4gPSByZWFkKGxvY2FsU3RvcmFnZSwgXCJvcGVuXCIsIGZhbHNlKTtcblx0XHRjb25zdCBleHBhbmRlZCA9IHJlYWQobG9jYWxTdG9yYWdlLCBcImV4cGFuZGVkXCIsIHRydWUpO1xuXHRcdHRoaXMubWFpbi5vcGVuID0gZXhwYW5kZWQ7XG5cdFx0aWYgKG9wZW4pIHRoaXMuc2hvdygpO1xuXG5cdFx0aWYgKCFzdXBwb3J0c1BvcG92ZXIpIHtcblx0XHRcdHJvb3QucXVlcnlTZWxlY3RvcihcIi5sYXVuY2hlclwiKS5hZGRFdmVudExpc3RlbmVyKFwiY2xpY2tcIiwgKCkgPT4gdGhpcy5zaG93KCkpO1xuXHRcdFx0cm9vdC5xdWVyeVNlbGVjdG9yKFwiLmNsb3NlXCIpLmFkZEV2ZW50TGlzdGVuZXIoXCJjbGlja1wiLCAoKSA9PiB0aGlzLmhpZGUoKSk7XG5cdFx0fVxuXHRcdGNvbnN0IGxhdW5jaGVyID0gcm9vdC5xdWVyeVNlbGVjdG9yKFwiLmxhdW5jaGVyXCIpO1xuXHRcdHRoaXMucGFuZWwuYWRkRXZlbnRMaXN0ZW5lcihcInRvZ2dsZVwiLCAoZXZlbnQpID0+IHtcblx0XHRcdGxhdW5jaGVyLmhpZGRlbiA9IGV2ZW50Lm5ld1N0YXRlID09PSBcIm9wZW5cIjtcblx0XHRcdHdyaXRlKGxvY2FsU3RvcmFnZSwgXCJvcGVuXCIsIGV2ZW50Lm5ld1N0YXRlID09PSBcIm9wZW5cIik7XG5cdFx0fSk7XG5cdFx0dGhpcy5tYWluLmFkZEV2ZW50TGlzdGVuZXIoXCJ0b2dnbGVcIiwgKCkgPT4gd3JpdGUobG9jYWxTdG9yYWdlLCBcImV4cGFuZGVkXCIsIHRoaXMubWFpbi5vcGVuKSk7XG5cdFx0dGhpcy5wYW5lbC5hZGRFdmVudExpc3RlbmVyKFwia2V5ZG93blwiLCAoZXZlbnQpID0+IHtcblx0XHRcdGlmIChldmVudC5rZXkgPT09IFwiRXNjYXBlXCIgJiYgdGhpcy5tYWluLm9wZW4pIHtcblx0XHRcdFx0ZXZlbnQucHJldmVudERlZmF1bHQoKTtcblx0XHRcdFx0dGhpcy5tYWluLm9wZW4gPSBmYWxzZTtcblx0XHRcdFx0dGhpcy5tYWluLnF1ZXJ5U2VsZWN0b3IoXCJzdW1tYXJ5XCIpLmZvY3VzKCk7XG5cdFx0XHR9XG5cdFx0fSk7XG5cblx0XHRmb3IgKGNvbnN0IHJhZGlvIG9mIHJvb3QucXVlcnlTZWxlY3RvckFsbCgnaW5wdXRbbmFtZT1cIm1vZGVcIl0nKSkge1xuXHRcdFx0cmFkaW8uY2hlY2tlZCA9IHJhZGlvLnZhbHVlID09PSB0aGlzLm1vZGU7XG5cdFx0XHRyYWRpby5hZGRFdmVudExpc3RlbmVyKFwiY2hhbmdlXCIsICgpID0+IHtcblx0XHRcdFx0ZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LnN0eWxlLmNvbG9yU2NoZW1lID0gcmFkaW8udmFsdWU7XG5cdFx0XHRcdHRoaXMucmVmcmVzaCgpO1xuXHRcdFx0fSk7XG5cdFx0fVxuXG5cdFx0cm9vdC5hZGRFdmVudExpc3RlbmVyKFwiaW5wdXRcIiwgKGV2ZW50KSA9PiB7XG5cdFx0XHRjb25zdCBpbnB1dCA9IGV2ZW50LnRhcmdldDtcblx0XHRcdGlmICghaW5wdXQuZGF0YXNldC5rZXkpIHJldHVybjtcblx0XHRcdGlmIChpbnB1dC50eXBlID09PSBcImNvbG9yXCIpIHRoaXMuc2V0KGlucHV0LmRhdGFzZXQua2V5LCBpbnB1dC52YWx1ZSk7XG5cdFx0fSk7XG5cdFx0cm9vdC5hZGRFdmVudExpc3RlbmVyKFwiY2hhbmdlXCIsIChldmVudCkgPT4ge1xuXHRcdFx0Y29uc3QgaW5wdXQgPSBldmVudC50YXJnZXQ7XG5cdFx0XHRpZiAoaW5wdXQudHlwZSAhPT0gXCJ0ZXh0XCIpIHJldHVybjtcblx0XHRcdGlmICghaW5wdXQuZGF0YXNldC5rZXkpIHJldHVybjtcblx0XHRcdGNvbnN0IHZhbHVlID0gaW5wdXQudmFsdWUudHJpbSgpO1xuXHRcdFx0aW5wdXQuc2V0Q3VzdG9tVmFsaWRpdHkoQ1NTLnN1cHBvcnRzKFwiY29sb3JcIiwgdmFsdWUpID8gXCJcIiA6IHQoXCJub3RBQ3NzQ29sb3JcIikpO1xuXHRcdFx0aWYgKGlucHV0LmNoZWNrVmFsaWRpdHkoKSkgdGhpcy5zZXQoaW5wdXQuZGF0YXNldC5rZXksIHZhbHVlKTtcblx0XHRcdGVsc2UgaW5wdXQucmVwb3J0VmFsaWRpdHkoKTtcblx0XHR9KTtcblx0XHRyb290LmFkZEV2ZW50TGlzdGVuZXIoXCJjbGlja1wiLCAoZXZlbnQpID0+IHtcblx0XHRcdGNvbnN0IGFjdGlvbiA9IGV2ZW50LnRhcmdldC5jbG9zZXN0KFwiW2RhdGEtYWN0aW9uXVwiKT8uZGF0YXNldC5hY3Rpb247XG5cdFx0XHRpZiAoYWN0aW9uKSB0aGlzW2FjdGlvbl0oZXZlbnQudGFyZ2V0LmNsb3Nlc3QoXCJbZGF0YS1hY3Rpb25dXCIpKTtcblx0XHR9KTtcblx0fVxuXG5cdC8qKlxuXHQgKiBAcGFyYW0ge3N0cmluZ30gbGVnZW5kXG5cdCAqIEBwYXJhbSB7W3N0cmluZywgc3RyaW5nXVtdfSB0b2tlbnMga2V5IGFuZCBsYWJlbFxuXHQgKiBAcGFyYW0ge2Jvb2xlYW59IFtyb2xlc10gbGFiZWwgcm93cyBieSB0b2tlbiBuYW1lIGFuZCBzaG93IHRoZSByb2xlXG5cdCAqL1xuXHRmaWVsZHNldChsZWdlbmQsIHRva2Vucywgcm9sZXMgPSBmYWxzZSkge1xuXHRcdGNvbnN0IHJvd3MgPSB0b2tlbnMubWFwKChba2V5LCBsYWJlbF0pID0+IHtcblx0XHRcdGNvbnN0IGlkID0gYCR7cm9sZXMgPyBcImFsbFwiIDogXCJtYWluXCJ9LSR7a2V5fWA7XG5cdFx0XHRjb25zdCBuYW1lID0gcm9sZXMgPyBgLS1jb2xvci0ke2tleX1gIDogbGFiZWw7XG5cdFx0XHRyZXR1cm4gYDxkaXYgY2xhc3M9XCJyb3dcIj5cblx0XHRcdFx0PGxhYmVsIGZvcj1cIiR7aWR9XCI+JHtuYW1lfTwvbGFiZWw+XG5cdFx0XHRcdDxpbnB1dCB0eXBlPVwiY29sb3JcIiBpZD1cIiR7aWR9XCIgZGF0YS1rZXk9XCIke2tleX1cIiB0aXRsZT1cIiR7dGhpcy5yb2xlc1trZXldfVwiPlxuXHRcdFx0XHQ8aW5wdXQgdHlwZT1cInRleHRcIiBkYXRhLWtleT1cIiR7a2V5fVwiIGFyaWEtbGFiZWw9XCIke3QoXCJjc3NWYWx1ZVwiLCB7IG5hbWUgfSl9XCIgc3BlbGxjaGVjaz1cImZhbHNlXCIgYXV0b2NvbXBsZXRlPVwib2ZmXCI+XG5cdFx0XHRcdCR7cm9sZXMgPyBgPHNwYW4gY2xhc3M9XCJyb2xlXCI+JHtsYWJlbH08L3NwYW4+YCA6IGA8b3V0cHV0IGZvcj1cIiR7aWR9XCIgZGF0YS1jb250cmFzdD1cIiR7a2V5fVwiPjwvb3V0cHV0PmB9XG5cdFx0XHQ8L2Rpdj5gO1xuXHRcdH0pO1xuXHRcdHJldHVybiBgPGZpZWxkc2V0PjxsZWdlbmQ+JHtsZWdlbmR9PC9sZWdlbmQ+JHtyb3dzLmpvaW4oXCJcIil9PC9maWVsZHNldD5gO1xuXHR9XG5cblx0c2hvdygpIHtcblx0XHRpZiAodGhpcy5wYW5lbC5zaG93UG9wb3ZlcikgdGhpcy5wYW5lbC5zaG93UG9wb3ZlcigpO1xuXHRcdGVsc2UgdGhpcy5wYW5lbC5oaWRkZW4gPSBmYWxzZTtcblx0XHR0aGlzLnNoYWRvd1Jvb3QucXVlcnlTZWxlY3RvcihcIi5sYXVuY2hlclwiKS5oaWRkZW4gPSB0cnVlO1xuXHRcdHdyaXRlKGxvY2FsU3RvcmFnZSwgXCJvcGVuXCIsIHRydWUpO1xuXHR9XG5cblx0aGlkZSgpIHtcblx0XHRpZiAodGhpcy5wYW5lbC5oaWRlUG9wb3ZlcikgdGhpcy5wYW5lbC5oaWRlUG9wb3ZlcigpO1xuXHRcdGVsc2UgdGhpcy5wYW5lbC5oaWRkZW4gPSB0cnVlO1xuXHRcdHRoaXMuc2hhZG93Um9vdC5xdWVyeVNlbGVjdG9yKFwiLmxhdW5jaGVyXCIpLmhpZGRlbiA9IGZhbHNlO1xuXHRcdHdyaXRlKGxvY2FsU3RvcmFnZSwgXCJvcGVuXCIsIGZhbHNlKTtcblx0fVxuXG5cdC8qKiBUaGUgc2NvcGUgYSBrZXkgaXMgZWRpdGVkIGluOiB0aGlzIGNvbnRleHQncyBzZWN0aW9uIGlmIGl0IGFscmVhZHkgaG9sZHMgdGhlIGtleSwgZWxzZSB0aGUgdG9wIGxldmVsLiAqL1xuXHRzY29wZShrZXkpIHtcblx0XHRyZXR1cm4gdGhpcy5kcmFmdFt0aGlzLmNvbnRleHRdICYmIGtleSBpbiB0aGlzLmRyYWZ0W3RoaXMuY29udGV4dF0gPyB0aGlzLmRyYWZ0W3RoaXMuY29udGV4dF0gOiB0aGlzLmRyYWZ0O1xuXHR9XG5cblx0LyoqIFRoZSByZXNvbHZlZCBSR0JBIG9mIGEgQ1NTIGNvbG9yIGluIG9uZSBtb2RlLiAqL1xuXHRyZXNvbHZlKHZhbHVlLCBtb2RlKSB7XG5cdFx0Y29uc3QgcHJvYmUgPSB0aGlzLnNoYWRvd1Jvb3QucXVlcnlTZWxlY3RvcihcIi5wcm9iZVwiKTtcblx0XHRwcm9iZS5zdHlsZS5jb2xvclNjaGVtZSA9IG1vZGU7XG5cdFx0cHJvYmUuc3R5bGUuY29sb3IgPSBcInRyYW5zcGFyZW50XCI7XG5cdFx0cHJvYmUuc3R5bGUuY29sb3IgPSB2YWx1ZTtcblx0XHRjb25zdCBjYW52YXMgPSAodGhpcy5jYW52YXMgPz89IG5ldyBPZmZzY3JlZW5DYW52YXMoMSwgMSkpO1xuXHRcdGNvbnN0IGNvbnRleHQgPSAodGhpcy5jb250ZXh0MmQgPz89IGNhbnZhcy5nZXRDb250ZXh0KFwiMmRcIiwgeyB3aWxsUmVhZEZyZXF1ZW50bHk6IHRydWUgfSkpO1xuXHRcdGNvbnRleHQuY2xlYXJSZWN0KDAsIDAsIDEsIDEpO1xuXHRcdGNvbnRleHQuZmlsbFN0eWxlID0gZ2V0Q29tcHV0ZWRTdHlsZShwcm9iZSkuY29sb3I7XG5cdFx0Y29udGV4dC5maWxsUmVjdCgwLCAwLCAxLCAxKTtcblx0XHRyZXR1cm4gWy4uLmNvbnRleHQuZ2V0SW1hZ2VEYXRhKDAsIDAsIDEsIDEpLmRhdGFdO1xuXHR9XG5cblx0LyoqIFNldCBvbmUgdG9rZW4gZm9yIHRoZSBwcmV2aWV3ZWQgbW9kZSwga2VlcGluZyB0aGUgb3RoZXIgbW9kZSBhcyBpdCBjdXJyZW50bHkgbG9va3MuICovXG5cdHNldChrZXksIHZhbHVlKSB7XG5cdFx0dGhpcy5yZW1lbWJlcigpO1xuXHRcdGNvbnN0IHNjb3BlID0gdGhpcy5zY29wZShrZXkpO1xuXHRcdGNvbnN0IG90aGVyID0gdGhpcy5tb2RlID09PSBcImxpZ2h0XCIgPyBcImRhcmtcIiA6IFwibGlnaHRcIjtcblx0XHRjb25zdCBjdXJyZW50ID0gc2NvcGVba2V5XTtcblx0XHRjb25zdCBvdGhlclZhbHVlID0gY3VycmVudCAmJiB0eXBlb2YgY3VycmVudCA9PT0gXCJvYmplY3RcIiA/IGN1cnJlbnRbb3RoZXJdIDogaGV4KHRoaXMucmVzb2x2ZShgdmFyKC0tY29sb3ItJHtrZXl9KWAsIG90aGVyKSk7XG5cdFx0c2NvcGVba2V5XSA9IHRoaXMubW9kZSA9PT0gXCJsaWdodFwiID8geyBsaWdodDogdmFsdWUsIGRhcms6IG90aGVyVmFsdWUgfSA6IHsgbGlnaHQ6IG90aGVyVmFsdWUsIGRhcms6IHZhbHVlIH07XG5cdFx0dGhpcy5jaGFuZ2VkKCk7XG5cdH1cblxuXHRyZW1lbWJlcigpIHtcblx0XHR0aGlzLmhpc3RvcnkucHVzaChjbG9uZSh0aGlzLmRyYWZ0KSk7XG5cdH1cblxuXHR1bmRvKCkge1xuXHRcdGlmICghdGhpcy5oaXN0b3J5Lmxlbmd0aCkgcmV0dXJuO1xuXHRcdHRoaXMuZHJhZnQgPSB0aGlzLmhpc3RvcnkucG9wKCk7XG5cdFx0dGhpcy5jaGFuZ2VkKCk7XG5cdH1cblxuXHRyZXNldCgpIHtcblx0XHR0aGlzLnJlbWVtYmVyKCk7XG5cdFx0dGhpcy5kcmFmdCA9IGNsb25lKHRoaXMuc2F2ZWQpO1xuXHRcdHRoaXMuY2hhbmdlZCgpO1xuXHRcdHRoaXMuc2F5KHQoXCJiYWNrVG9UaGVTYXZlZFwiKSk7XG5cdH1cblxuXHRjaGFuZ2VkKCkge1xuXHRcdHdyaXRlKHNlc3Npb25TdG9yYWdlLCBcImRyYWZ0XCIsIHRoaXMuZGlydHkgPyB0aGlzLmRyYWZ0IDogdW5kZWZpbmVkKTtcblx0XHR0aGlzLmFwcGx5UHJldmlldygpO1xuXHRcdHRoaXMucmVmcmVzaCgpO1xuXHR9XG5cblx0Z2V0IGRpcnR5KCkge1xuXHRcdHJldHVybiBKU09OLnN0cmluZ2lmeSh0aGlzLmRyYWZ0KSAhPT0gSlNPTi5zdHJpbmdpZnkodGhpcy5zYXZlZCk7XG5cdH1cblxuXHQvKiogV3JpdGUgdGhlIGRyYWZ0IG9udG8gdGhlIHBhZ2UgYXMgaW5saW5lIGN1c3RvbSBwcm9wZXJ0aWVzLiAqL1xuXHRhcHBseVByZXZpZXcoKSB7XG5cdFx0Y29uc3Qgc3R5bGUgPSBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc3R5bGU7XG5cdFx0Zm9yIChjb25zdCB0b2tlbiBvZiB0aGlzLnRva2Vucykge1xuXHRcdFx0Y29uc3QgdmFsdWUgPSB0aGlzLmRyYWZ0W3RoaXMuY29udGV4dF0/Llt0b2tlbi5rZXldID8/IHRoaXMuZHJhZnRbdG9rZW4ua2V5XTtcblx0XHRcdGlmICh2YWx1ZSA9PT0gdW5kZWZpbmVkKSBzdHlsZS5yZW1vdmVQcm9wZXJ0eShgLS1jb2xvci0ke3Rva2VuLmtleX1gKTtcblx0XHRcdGVsc2Ugc3R5bGUuc2V0UHJvcGVydHkoYC0tY29sb3ItJHt0b2tlbi5rZXl9YCwgdG9Dc3ModmFsdWUpKTtcblx0XHR9XG5cdH1cblxuXHQvKiogVXBkYXRlIGV2ZXJ5IGlucHV0LCBjb250cmFzdCByZXN1bHQgYW5kIGJ1dHRvbiB0byBtYXRjaCB0aGUgZHJhZnQgYW5kIHRoZSBwcmV2aWV3ZWQgbW9kZS4gKi9cblx0cmVmcmVzaCgpIHtcblx0XHRjb25zdCByb290ID0gdGhpcy5zaGFkb3dSb290O1xuXHRcdGNvbnN0IG1vZGUgPSB0aGlzLm1vZGU7XG5cdFx0Zm9yIChjb25zdCByYWRpbyBvZiByb290LnF1ZXJ5U2VsZWN0b3JBbGwoJ2lucHV0W25hbWU9XCJtb2RlXCJdJykpIHJhZGlvLmNoZWNrZWQgPSByYWRpby52YWx1ZSA9PT0gbW9kZTtcblx0XHRmb3IgKGNvbnN0IGlucHV0IG9mIHJvb3QucXVlcnlTZWxlY3RvckFsbChcImlucHV0W2RhdGEta2V5XVwiKSkge1xuXHRcdFx0Y29uc3Qga2V5ID0gaW5wdXQuZGF0YXNldC5rZXk7XG5cdFx0XHRjb25zdCByZ2JhID0gdGhpcy5yZXNvbHZlKGB2YXIoLS1jb2xvci0ke2tleX0pYCwgbW9kZSk7XG5cdFx0XHRpZiAoaW5wdXQudHlwZSA9PT0gXCJjb2xvclwiKSBpbnB1dC52YWx1ZSA9IGhleChyZ2JhKTtcblx0XHRcdGVsc2UgaWYgKGlucHV0ICE9PSByb290LmFjdGl2ZUVsZW1lbnQpIHtcblx0XHRcdFx0Y29uc3QgdmFsdWUgPSB0aGlzLnNjb3BlKGtleSlba2V5XTtcblx0XHRcdFx0aW5wdXQudmFsdWUgPSB2YWx1ZSA9PT0gdW5kZWZpbmVkID8gKHJnYmFbM10gPT09IDI1NSA/IGhleChyZ2JhKSA6IGByZ2IoJHtyZ2JhLnNsaWNlKDAsIDMpLmpvaW4oXCIgXCIpfSAvICR7KHJnYmFbM10gLyAyNTUpLnRvRml4ZWQoMil9KWApIDogdHlwZW9mIHZhbHVlID09PSBcInN0cmluZ1wiID8gdmFsdWUgOiB2YWx1ZVttb2RlXTtcblx0XHRcdFx0aW5wdXQuc2V0Q3VzdG9tVmFsaWRpdHkoXCJcIik7XG5cdFx0XHR9XG5cdFx0fVxuXHRcdGZvciAoY29uc3Qgb3V0cHV0IG9mIHJvb3QucXVlcnlTZWxlY3RvckFsbChcIm91dHB1dFtkYXRhLWNvbnRyYXN0XVwiKSkge1xuXHRcdFx0Y29uc3QgcGFpciA9IENPTlRSQVNULmZpbmQoKFt0ZXh0XSkgPT4gdGV4dCA9PT0gb3V0cHV0LmRhdGFzZXQuY29udHJhc3QpO1xuXHRcdFx0aWYgKCFwYWlyIHx8ICF0aGlzLnJvbGVzW3BhaXJbMV1dKSB7XG5cdFx0XHRcdG91dHB1dC50ZXh0Q29udGVudCA9IFwiXCI7XG5cdFx0XHRcdGNvbnRpbnVlO1xuXHRcdFx0fVxuXHRcdFx0Y29uc3QgW3RleHQsIGJhY2tncm91bmQsIG1pbmltdW1dID0gcGFpcjtcblx0XHRcdGNvbnN0IGJhY2sgPSBvdmVyKHRoaXMucmVzb2x2ZShgdmFyKC0tY29sb3ItJHtiYWNrZ3JvdW5kfSlgLCBtb2RlKSwgWzI1NSwgMjU1LCAyNTVdKTtcblx0XHRcdGNvbnN0IHZhbHVlID0gcmF0aW8ob3Zlcih0aGlzLnJlc29sdmUoYHZhcigtLWNvbG9yLSR7dGV4dH0pYCwgbW9kZSksIGJhY2spLCBiYWNrKTtcblx0XHRcdGNvbnN0IHBhc3MgPSB2YWx1ZSA+PSBtaW5pbXVtO1xuXHRcdFx0b3V0cHV0LmRhdGFzZXQucGFzcyA9IFN0cmluZyhwYXNzKTtcblx0XHRcdG91dHB1dC50ZXh0Q29udGVudCA9IHQoXCJjb250cmFzdFwiLCB7IHJhdGlvOiB2YWx1ZS50b0ZpeGVkKDEpLCBncm91bmQ6IGJhY2tncm91bmQgPT09IFwicGFnZVwiID8gdChcInRoZVBhZ2VcIikgOiB0KFwidGhlQnJhbmRDb2xvclwiKSwgdmVyZGljdDogcGFzcyA/IHQoXCJwYXNzZXNcIikgOiB0KFwiYmVsb3dcIiwgeyBtaW5pbXVtIH0pIH0pO1xuXHRcdH1cblx0XHRyb290LnF1ZXJ5U2VsZWN0b3IoJ1tkYXRhLWFjdGlvbj1cInVuZG9cIl0nKS5kaXNhYmxlZCA9ICF0aGlzLmhpc3RvcnkubGVuZ3RoO1xuXHRcdHJvb3QucXVlcnlTZWxlY3RvcignW2RhdGEtYWN0aW9uPVwicmVzZXRcIl0nKS5kaXNhYmxlZCA9ICF0aGlzLmRpcnR5O1xuXHRcdHJvb3QucXVlcnlTZWxlY3RvcihcIi5mbGFnXCIpLmhpZGRlbiA9ICF0aGlzLmRpcnR5O1xuXHR9XG5cblx0YXN5bmMgc2F2ZSgpIHtcblx0XHR0aGlzLnNheSh0KFwic2F2aW5nXCIpKTtcblx0XHR0cnkge1xuXHRcdFx0Y29uc3QgcmVzcG9uc2UgPSBhd2FpdCBmZXRjaChFTkRQT0lOVCwgeyBtZXRob2Q6IFwiUE9TVFwiLCBoZWFkZXJzOiB7IFwiY29udGVudC10eXBlXCI6IFwiYXBwbGljYXRpb24vanNvblwiIH0sIGJvZHk6IEpTT04uc3RyaW5naWZ5KHRoaXMuZHJhZnQpIH0pO1xuXHRcdFx0Y29uc3QgcmVzdWx0ID0gYXdhaXQgcmVzcG9uc2UuanNvbigpO1xuXHRcdFx0aWYgKCFyZXNwb25zZS5vaykgdGhyb3cgbmV3IEVycm9yKHJlc3VsdC5lcnJvcik7XG5cdFx0XHR0aGlzLnNhdmVkID0gY2xvbmUodGhpcy5kcmFmdCk7XG5cdFx0XHR0aGlzLmhpc3RvcnkgPSBbXTtcblx0XHRcdHdyaXRlKHNlc3Npb25TdG9yYWdlLCBcImRyYWZ0XCIsIHVuZGVmaW5lZCk7XG5cdFx0XHR0aGlzLnJlZnJlc2goKTtcblx0XHRcdHRoaXMuc2F5KHQoXCJzYXZlZFRvVGhlXCIsIHsgZmlsZTogcmVzdWx0LmZpbGUgfSkpO1xuXHRcdH0gY2F0Y2ggKGVycm9yKSB7XG5cdFx0XHR0aGlzLnNheSh0KFwibm90U2F2ZWRcIiwgeyBtZXNzYWdlOiBlcnJvci5tZXNzYWdlIH0pKTtcblx0XHR9XG5cdH1cblxuXHRkb3dubG9hZCgpIHtcblx0XHRjb25zdCBibG9iID0gbmV3IEJsb2IoW2Ake0pTT04uc3RyaW5naWZ5KHRoaXMuZHJhZnQsIG51bGwsIFwiXFx0XCIpfVxcbmBdLCB7IHR5cGU6IFwiYXBwbGljYXRpb24vanNvblwiIH0pO1xuXHRcdGNvbnN0IGxpbmsgPSBPYmplY3QuYXNzaWduKGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJhXCIpLCB7IGhyZWY6IFVSTC5jcmVhdGVPYmplY3RVUkwoYmxvYiksIGRvd25sb2FkOiBcInRoZW1lLmpzb25cIiB9KTtcblx0XHRsaW5rLmNsaWNrKCk7XG5cdFx0VVJMLnJldm9rZU9iamVjdFVSTChsaW5rLmhyZWYpO1xuXHRcdHRoaXMuc2F5KHQoXCJkb3dubG9hZGVkUHV0SXRJblwiLCB7IGZvbGRlcjogdGhpcy5maWxlLnJlcGxhY2UoL3RoZW1lXFwuanNvbiQvLCBcIlwiKSB9KSk7XG5cdH1cblxuXHRzYXkobWVzc2FnZSkge1xuXHRcdHRoaXMuc3RhdHVzLnRleHRDb250ZW50ID0gbWVzc2FnZTtcblx0fVxufVxuXG5pZiAoIWN1c3RvbUVsZW1lbnRzLmdldChcInRoZW1lLXBhbmVsXCIpKSBjdXN0b21FbGVtZW50cy5kZWZpbmUoXCJ0aGVtZS1wYW5lbFwiLCBUaGVtZVBhbmVsKTtcbiJdLAogICJtYXBwaW5ncyI6ICI7QUFLQSxJQUFNLFdBQVc7QUFHakIsSUFBTSxJQUFJLENBQUMsS0FBSyxPQUFPLENBQUMsTUFBTSxPQUFPLE9BQU8sRUFBRSxjQUFjLEtBQUssSUFBSTtBQUNyRSxJQUFNLFFBQVE7QUFHZCxJQUFNLFNBQVM7QUFBQSxFQUNkLEVBQUUsUUFBUSxTQUFTLFFBQVEsQ0FBQyxDQUFDLFVBQVUsWUFBWSxHQUFHLENBQUMsZUFBZSxtQkFBbUIsR0FBRyxDQUFDLGFBQWEsa0JBQWtCLEdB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QUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FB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
