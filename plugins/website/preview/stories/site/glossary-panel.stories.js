export default { title: "Site sections/glossary-panel" };

/** The terms and tags the script reads, as `buildGlossary` writes them. */
const json = JSON.stringify({
	code: "CS 101",
	readingLabel: "Reading",
	tags: {
		test: [{ key: "test-1", label: "Test 1", order: 1 }],
		chapter: [{ key: "binary", label: "Binary basics", order: 1 }],
		meeting: [{ key: "w1d1", label: "Week 1 · Tuesday", order: 1, when: "Tuesday, September 1", deck: "What is a computer?" }],
		topic: [],
	},
	terms: [
		{
			id: "binary",
			term: "binary",
			plain: "binary",
			key: "binary",
			azOrder: 0,
			azGroup: { key: "b", label: "B" },
			group: "",
			definition: "A number system with only two digits, 0 and 1.",
			example: "",
			meta: "",
			sig: "",
			ref: null,
			tags: { test: ["test-1"], chapter: ["binary"], meeting: ["w1d1"], topic: [] },
			taught: [{ week: 1, day: 1, slide: 3, weekday: "Tuesday", href: "/slides/week-1-day-1/#s3" }],
		},
	],
});

export const Default = { args: { json, default: "<dl><dt>binary</dt><dd>A number system with only two digits, 0 and 1.</dd></dl>" } };
