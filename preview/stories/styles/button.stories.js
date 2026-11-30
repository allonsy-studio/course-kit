export default {
	title: "Shared styles/button",
	name: ".button",
	section: "Button",
	summary: "An action as a pill, 44px tall, on an `<a href>` or a `<button>`. The primary button is the accent fill; the secondary is outlined. `<download-button>`, `<today-link>`, `<check-controls>` and the booking link use it.",
	attributes: [
		{ name: 'class="button"', text: "The primary action: the accent fill, darker on hover and focus." },
		{ name: 'data-variant="secondary"', text: "The outlined pill, for the action beside a primary one (Reset beside Check)." },
	],
};

export const Primary = { markup: '<button type="button" class="button">See results</button>\n<a class="button" href="#">Book a time</a>' };

export const Secondary = { markup: '<button type="button" class="button" data-variant="secondary">Clear my answers</button>\n<a class="button" data-variant="secondary" href="#">Download</a>' };

export const Pair = { name: "Primary and secondary", markup: '<p style="display: flex; flex-wrap: wrap; gap: 0.8em">\n\t<button type="button" class="button">Check</button>\n\t<button type="button" class="button" data-variant="secondary">Reset</button>\n</p>' };
