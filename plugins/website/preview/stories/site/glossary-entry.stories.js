export default { title: "Site sections/glossary-entry" };

export const Default = {
	wrap: "<dl>{story}</dl>",
	args: {
		entry: {
			term: "binary",
			definition: "A number system with only two digits, 0 and 1.",
			example: "<code>1011</code> is eleven: 8 + 2 + 1.",
			tags: { test: [{ label: "Test 1" }], chapter: [], meeting: [{ label: "Week 1" }], topic: [] },
			taught: [{ href: "/slides/week-1-day-1/", week: 1, weekday: "Tuesday", slide: 2 }],
		},
	},
};
