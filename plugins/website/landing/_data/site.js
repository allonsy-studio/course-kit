// Site facts for the layouts, read from package.json & project.json when Eleventy runs.

import { readFile } from "node:fs/promises";
import path from "node:path";

import { accentHex, buildSite, npmRelease } from "@allons-y/webc-patterns/project";
import { host } from "@allons-y/webc-oss-site";

export default async () => {
	const projectPath = path.join(import.meta.dirname, "project.json");
	const project = JSON.parse(await readFile(projectPath, "utf8"));
	const site = buildSite({
		packagePath: path.resolve(import.meta.dirname, "../../../../packages/course-kit/package.json"),
		projectPath,
		host,
	});
	// The footer shows npm badges once the package has a release. Until then there is nothing at the npm link to open, so it is left out.
	const release = await npmRelease(site.packageName);
	return {
		...site,
		// The lede says what the site is for. The package description is about core, which this page is not.
		description: project.lede,
		npm: release ? site.npm : null,
		npmRelease: release,
		badgeColor: accentHex(path.join(import.meta.dirname, "../content/assets/styles/project.css")),
	};
};
