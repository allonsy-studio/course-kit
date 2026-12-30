/** Data for the virtual 404 page, published as `/404.html`: the file most hosts serve for a missing address. */
export default {
	layout: "base",
	permalink: "/404.html",
	indexed: false,
	eleventyComputed: {
		title: (data) => data.copy.notFound.pageNotFound,
		description: (data) => data.copy.notFound.description,
	},
};
