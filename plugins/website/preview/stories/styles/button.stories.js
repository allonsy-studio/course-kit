export default {
	title: "Shared styles/button",
	name: ".button",
	section: "Button",
	summary: "An action as a pill, 44px tall, on an `<a href>` or a `<button>`. The primary button is the accent fill; the secondary is outlined. `<download-button>`, `<today-link>`, `<check-controls>` and the booking link use it.",
	attributes: [
		{ name: 'class="button"', text: "The primary action: the accent fill, darker on hover and focus." },
		{ name: 'data-variant="secondary"', text: "The outlined pill, for the action beside a primary one (Reset beside Check)." },
		{ name: "disabled", text: "On a `<button>`: muted and not clickable, in either variant. A link can't be disabled; leave it out until it has somewhere to go." },
	],
};

export const Primary = { markup: '<button type="button" class="button">See results</button>\n<a class="button" href="#">Book a time</a>' };

export const Secondary = { markup: '<button type="button" class="button" data-variant="secondary">Clear my answers</button>\n<a class="button" data-variant="secondary" href="#">Download</a>' };

export const WithIcon = { name: "With an icon", markup: '<a class="button" data-variant="secondary" href="#" download>\n\t<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="inline-size: 1em; block-size: 1em"><path d="M8 2v8" /><path d="M4.5 7 8 10.5 11.5 7" /><path d="M2.5 12.5h11" /></svg>\n\tDownload the starter files\n</a>' };

export const LongLabel = { name: "Long label", markup: '<div style="max-inline-size: 14em">\n\t<button type="button" class="button">Try the questions I missed on this worksheet</button>\n</div>' };

export const Disabled = { markup: '<button type="button" class="button" disabled>See results</button>\n<button type="button" class="button" data-variant="secondary" disabled>Clear my answers</button>' };
