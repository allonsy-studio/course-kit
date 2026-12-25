export default { title: "Building blocks/link-section" };

export const Default = {
	wrap: "<h2>Page</h2>\n{story}",
	args: {
		title: "Read before class",
		items: [
			{ title: "CS Field Guide: Introduction", href: "https://www.csfieldguide.org.nz/en/chapters/introduction/" },
			{ title: "Chapter 1", note: "pages 1–20" },
			{ title: "CS Field Guide: Data representation", href: "https://www.csfieldguide.org.nz/en/chapters/data-representation/", extra: { text: "numbers", href: "https://www.csfieldguide.org.nz/en/chapters/data-representation/numbers/", after: "(skim)" } },
		],
	},
};

export const Empty = { wrap: "<h2>Page</h2>\n{story}", args: { empty: "Nothing to read this week.", items: [] } };
