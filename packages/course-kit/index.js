/**
 * The course site's Eleventy setup was here before 1.0.0. An older `eleventy.config.js` still imports it, so say where it went.
 * @throws {Error} always, with the steps to take
 */
export default function courseKit() {
	throw new Error(
		"The course website is now its own package, @allons-y/course-kit-website. In your course folder, run `npm install @allons-y/course-kit-website` (or `yarn add`), " +
			'then change the import in eleventy.config.js to `import courseKit from "@allons-y/course-kit-website";`. ' +
			"Every step: https://github.com/allonsy-studio/course-kit/blob/main/packages/course-kit/docs/migrating/1.0.0.md",
	);
}
