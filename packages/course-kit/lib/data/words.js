/** The wording the term dates and lesson plans use. The course's `_data/strings.json` overrides any of it, under the same `term` and `lessons` keys. */
export const COURSE_WORDS = Object.freeze({
	lessons: Object.freeze({
		welcomeRecapThePrevious: "Welcome, recap the previous class, open questions",
		welcomeIntroductionsHowThe: "Welcome, introductions, how the course runs",
		instructionThisWeeksTopics: "Instruction: this week's topics (see above)",
		guidedPracticeLabWork: "Guided practice / lab work",
		wrapupRecapPreviewNext: "Wrap-up: recap, preview next class, assignment reminders",
		buffer: "Buffer",
		collegeHoliday: "College holiday",
		introduceThisWeeksMaterial: "Introduce this week's material",
		continuePracticeAndLab: "Continue, practice, and lab work",
		tbd: "TBD",
	}),
	term: Object.freeze({
		classesBegin: "Classes begin",
		collegeHoliday: "College holiday",
		lastDayOfClasses: "Last day of classes",
		readingDaysNoClasses: "Reading days (no classes or exams)",
		finalExaminationPeriod: "Final examination period",
		preregistrationForTheNext: "Pre-registration for the next term opens",
	}),
});

/**
 * One group of the wording, with the course's own strings over the defaults.
 * @param {keyof typeof COURSE_WORDS} group
 * @param {Record<string, Record<string, string>>} [strings] the parsed `strings.json`
 * @returns {Record<string, string>}
 */
export const wordsFor = (group, strings = {}) => ({ ...COURSE_WORDS[group], ...strings[group] });
