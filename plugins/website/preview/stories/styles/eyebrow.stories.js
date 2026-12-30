export default {
	title: "Shared styles/eyebrow",
	name: ".eyebrow",
	section: "Label",
	summary: "The small-caps label: muted, semi-bold, spaced 0.08em, at the small type size. `<eyebrow>` renders it; put the class on any `<p>`, `<span>`, `<legend>`, `<dt>` or heading that labels what follows. Table headers get it without a class.",
	attributes: [{ name: 'class="eyebrow"', text: "On the label element. A `<p>` loses its block margins; spacing around the label is the component's." }],
};

export const Default = { markup: '<p class="eyebrow">Due this week</p>\n<p>Project 1: a personal page</p>' };

export const Elements = { name: "On other elements", markup: '<dl>\n\t<dt class="eyebrow">Office hours</dt>\n\t<dd>Tuesdays 2–4 PM</dd>\n</dl>\n<table>\n\t<thead><tr><th>Week</th><th>Topic</th></tr></thead>\n\t<tbody><tr><td>1</td><td>HTML</td></tr></tbody>\n</table>' };
