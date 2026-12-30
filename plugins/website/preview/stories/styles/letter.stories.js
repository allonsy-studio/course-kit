export default {
	title: "Shared styles/letter",
	name: ".letter",
	section: "Letter badge",
	summary: "A choice's or bank entry's letter in a small mono tile. `<choice-list>`, `<practice-match>` and the worksheet's answer key use it.",
	attributes: [{ name: 'class="letter"', text: "On a `<span>` beside the text it labels." }],
};

export const Default = { markup: '<p><span class="letter">a</span> A block-level element</p>\n<p><span class="letter">b</span> An inline element</p>' };
