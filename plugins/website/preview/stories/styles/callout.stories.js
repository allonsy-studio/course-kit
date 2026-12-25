export default {
	title: "Shared styles/callout",
	name: ".callout",
	section: "Status card",
	summary:
		"The status card: a 4px edge and a wash of its color, square on the edge side. The parent sets the color with `--tone`, read by style queries. `<callout>` renders one from its `type`, and each worksheet question is one.",
	attributes: [
		{ name: 'class="callout"', text: "On a block element, inside the element that sets its tone. With no tone, it uses the accent color." },
		{ name: "--tone", text: "On the parent: `success`, `warning` or `error` colors the edge and wash, and sets `--callout-ink`, a 7:1 color for status text inside. `muted` is the neutral card." },
		{ name: 'class="callout-tone"', text: "An optional wrapper with `display: contents`, to carry `--tone` without adding a box." },
	],
};

const card = (tone, text) => `<div class="callout-tone"${tone ? ` style="--tone: ${tone}"` : ""}><div class="callout"><p>${text}</p></div></div>`;

export const Tone = {
	markup: `<div style="display: grid; gap: 1em">\n${[card("", "Bring a laptop to every class."), card("success", "Your answers are saved in this browser."), card("warning", "This section's final exam is on a different day."), card("error", "The file could not be read."), card("muted", "An unchecked question.")].join("\n")}\n</div>`,
};
