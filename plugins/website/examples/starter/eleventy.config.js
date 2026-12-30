import courseKit from "@allons-y/course-kit-website";

/** @param {import('@11ty/eleventy').UserConfig} config */
export default async function (config) {
	courseKit(config, {
		root: import.meta.dirname,
		institution: { name: "Example College", timezone: "America/New_York" },
	});
}
