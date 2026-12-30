import { KNOWN_REFLOW } from "../support/known.js";
import { A11Y_RUNS, MODES, REFLOW_WIDTH, VIEWPORTS } from "../support/config.js";

/** axe-core (WCAG 2.2 AAA plus best practices) against every built page: light and dark at the desktop and mobile widths, forced colors at desktop. */
const pages = Cypress.env("pages") || [];

/** This shard's pages, plus its part of `REFLOW_FRAMES` when a pull request leaves them out. Each is checked once. */
const reflowPages = Cypress.env("reflowPages") || [];

describe("accessibility", () => {
	pages.forEach((url) => {
		describe(url, () => {
			A11Y_RUNS.forEach(([name, mode]) => {
				it(`${name}, ${mode}`, () => {
					cy.viewport(...VIEWPORTS[name]);
					cy.emulateMedia(MODES[mode]);
					cy.visit(url);
					cy.checkPageA11y({ contrast: mode !== "forced-colors" });
				});
			});
		});
	});
});

describe(`reflow at ${REFLOW_WIDTH}px`, () => {
	reflowPages.forEach((url) => {
		it(`${url} has no sideways scroll`, () => {
			cy.viewport(REFLOW_WIDTH, 640);
			cy.emulateMedia(MODES.light);
			cy.visit(url);
			cy.checkReflow(KNOWN_REFLOW.some((known) => known.url === url));
		});
	});
});
