import {
	NOT_TRACKED,
	type Advisories,
	type Advisory,
	type AdvisoryComparison,
	type AdvisoryRelatedRule,
	type AdvisoryRun,
} from "@/features/advisories/api";

/*
 * API-shaped answers for tests and stories (hrms-backend-v2
 * `GET /companies/{companyId}/advisories`, section 2 of
 * 15_advisory-comparison-page.md). The model's text and the company's own
 * names are kept short and their words are counted, so the page test can
 * hold the page's own words to their budget. The third advisory was saved
 * before headlines, so it still reads as its message.
 */

/** A run that ended with advisories, started by a person. */
export const SUCCEEDED_RUN: AdvisoryRun = {
	runId: "run-1",
	status: "SUCCEEDED",
	failure: null,
	requestedAt: "2026-12-16T01:00:00Z",
	finishedAt: "2026-12-16T01:04:00Z",
	rulesCompared: 14,
	regulationItemsCompared: 32,
};

/** A run saved and waiting for the task. */
export const PENDING_RUN: AdvisoryRun = {
	runId: "run-2",
	status: "PENDING",
	failure: null,
	requestedAt: "2026-12-18T02:00:00Z",
	finishedAt: null,
	rulesCompared: null,
	regulationItemsCompared: null,
};

/** A run that ended without advisories because the model could not be reached. */
export const FAILED_RUN: AdvisoryRun = {
	runId: "run-2",
	status: "FAILED",
	failure: "MODEL_UNAVAILABLE",
	requestedAt: "2026-12-18T02:00:00Z",
	finishedAt: "2026-12-18T02:01:00Z",
	rulesCompared: null,
	regulationItemsCompared: null,
};

/** 8 words; the page no longer shows the overall note. */
const OVERALL_NOTE = "One rule differs and one change is coming.";
/** 5 words, then 3 for the law's figure. */
const UPCOMING_HEADLINE = "Overtime rate rises next July";
/** 4 words, then 2 for the law's figure. */
const HOLIDAYS_HEADLINE = "2027 public holidays announced";
/** 5 words, and no figure. */
const WAGE_HEADLINE = "Minimum wage for cleaners rises";
/** 5 words: an advisory saved before headlines. */
const AWARENESS_MESSAGE = "Sick leave needs a certificate.";
/** Behind the folded "handled outside Horaion" line, so not counted. */
const OUTSIDE_HEADLINES = [
	"Annual leave is not recorded",
	"Childcare leave is not recorded",
];

/**
 * The model's words `ADVISORIES_FIXTURE` shows with every fold closed: the
 * three changes to come, each headline with its figure.
 */
export const ADVISORIES_FIXTURE_MODEL_WORDS = 5 + 3 + (4 + 2) + 5;

/** The work policy's daily limit, which the daily hours comparison reads: its name is the company's own text. */
export const WORK_POLICY_RULE: AdvisoryRelatedRule = {
	kind: "CONSTRAINT",
	ruleId: "5d11a350-0928-4eab-8367-845c063bab2f",
	relation: "DIFFERS",
	name: "Most hours a day",
	level: "COMPANY",
	departmentId: null,
	departmentName: null,
	branchId: null,
	lengthMinutes: null,
};

/** A department's shift that runs past the law's hours with no break. */
export const MORNING_SHIFT_RULE: AdvisoryRelatedRule = {
	kind: "SHIFT",
	ruleId: "0b6c6a52-7d1e-4f43-9d0f-0a8b0c1f2e01",
	relation: "DIFFERS",
	name: "Morning",
	level: null,
	departmentId: "d-1",
	departmentName: "Kitchen",
	branchId: "b-1",
	lengthMinutes: 480,
};

/** A shift of another department that runs past the law's hours with no break. */
export const HOUSEKEEPING_SHIFT_RULE: AdvisoryRelatedRule = {
	...MORNING_SHIFT_RULE,
	ruleId: "0b6c6a52-7d1e-4f43-9d0f-0a8b0c1f2e03",
	name: "Night",
	departmentId: "d-2",
	departmentName: "Housekeeping",
	lengthMinutes: 720,
};

/** The work policy rule on overtime, which matches the law. */
const OVERTIME_RULE: AdvisoryRelatedRule = {
	...WORK_POLICY_RULE,
	ruleId: "7a3e1f40-5b2c-4d8e-9f10-1c2d3e4f5a60",
	relation: "MATCHES",
	name: "Overtime a month",
};

/** The work policy's weekly rest day rule, which matches the law. */
const REST_DAY_RULE: AdvisoryRelatedRule = {
	...WORK_POLICY_RULE,
	ruleId: "3c9d2b71-8e4f-4a05-b6c7-2d3e4f5a6b70",
	relation: "MATCHES",
	name: "Rest day",
};

/** The words of the company's own names `ADVISORIES_FIXTURE` shows: the break's department. */
export const ADVISORIES_FIXTURE_RULE_NAME_WORDS = 1;

/** A work policy rule no comparison covers, which the model's discrepancy is about. */
export const REST_BETWEEN_SHIFTS_RULE: AdvisoryRelatedRule = {
	kind: "CONSTRAINT",
	ruleId: "9e2f4c61-3a7b-4d8e-8f90-4b5c6d7e8f91",
	relation: "DIFFERS",
	name: "Rest between shifts",
	level: "COMPANY",
	departmentId: null,
	departmentName: null,
	branchId: null,
	lengthMinutes: null,
};

const MOM_HOURS =
	"https://www.mom.gov.sg/employment-practices/hours-of-work-overtime-and-rest-days";

/** Two shifts with no break past the law's six hours. */
export const BREAK_COMPARISON: AdvisoryComparison = {
	key: "BREAK_DURING_A_SHIFT",
	status: "DIFFERS",
	yours: null,
	law: 6,
	unit: "HOURS",
	bound: "AT_MOST",
	affected: 2,
	sourceUrl: MOM_HOURS,
	sourceLabel: "MOM: hours of work",
	subjectKey: "COMPARISON:BREAK_DURING_A_SHIFT",
	decision: null,
	rules: [
		MORNING_SHIFT_RULE,
		{
			...MORNING_SHIFT_RULE,
			ruleId: "0b6c6a52-7d1e-4f43-9d0f-0a8b0c1f2e02",
			name: "Evening",
			lengthMinutes: 450,
		},
	],
};

/** 63 shifts with no break across two departments, of which the API lists the first 50. */
export const MANY_BREAKS_COMPARISON: AdvisoryComparison = {
	...BREAK_COMPARISON,
	affected: 63,
	rules: Array.from({ length: 50 }, (_, index) => ({
		...(index % 2 === 0 ? MORNING_SHIFT_RULE : HOUSEKEEPING_SHIFT_RULE),
		ruleId: `0b6c6a52-7d1e-4f43-9d0f-0a8b0c1f3e${String(index).padStart(2, "0")}`,
		name: `Shift ${index + 1}`,
	})),
};

/** The work policy's daily limit, above the law's. */
export const DAILY_HOURS_COMPARISON: AdvisoryComparison = {
	key: "MOST_WORK_HOURS_A_DAY",
	status: "DIFFERS",
	yours: 14,
	law: 12,
	unit: "HOURS",
	bound: "AT_MOST",
	affected: 1,
	sourceUrl: MOM_HOURS,
	sourceLabel: "Employment Act s 38(8)",
	subjectKey: "COMPARISON:MOST_WORK_HOURS_A_DAY",
	decision: null,
	rules: [WORK_POLICY_RULE],
};

/** The work policy's overtime a month, the same as the law's. */
export const OVERTIME_COMPARISON: AdvisoryComparison = {
	key: "MOST_OVERTIME_HOURS_A_MONTH",
	status: "MATCHES",
	yours: 72,
	law: 72,
	unit: "HOURS",
	bound: "AT_MOST",
	affected: 0,
	sourceUrl: MOM_HOURS,
	sourceLabel: "Employment Act s 38(5)",
	subjectKey: "COMPARISON:MOST_OVERTIME_HOURS_A_MONTH",
	decision: null,
	rules: [OVERTIME_RULE],
};

/** The work policy's rest days a week, the law's least. */
export const REST_DAYS_COMPARISON: AdvisoryComparison = {
	key: "REST_DAYS_A_WEEK",
	status: "MATCHES",
	yours: 1,
	law: 1,
	unit: "DAYS",
	bound: "AT_LEAST",
	affected: 0,
	sourceUrl: MOM_HOURS,
	sourceLabel: "MOM: hours of work",
	subjectKey: "COMPARISON:REST_DAYS_A_WEEK",
	decision: null,
	rules: [REST_DAY_RULE],
};

/** No rule on the longest run without a rest day. */
export const LONGEST_RUN_COMPARISON: AdvisoryComparison = {
	key: "LONGEST_RUN_WITHOUT_A_REST_DAY",
	status: "NOT_SET",
	yours: null,
	law: 12,
	unit: "DAYS",
	bound: "AT_MOST",
	affected: 0,
	sourceUrl: MOM_HOURS,
	sourceLabel: null,
	subjectKey: "COMPARISON:LONGEST_RUN_WITHOUT_A_REST_DAY",
	decision: null,
	rules: [],
};

/** A change to come, dated by its regulation, with or without a figure. */
const upcomingAdvisory = (
	index: number,
	headline: string,
	law: string | null,
	effectiveFrom: string
): Advisory => ({
	advisoryId: `adv-up-${index}`,
	type: "UPCOMING_CHANGE",
	priority: "MEDIUM",
	headline,
	yours: null,
	law,
	message: null,
	suggestedAction: null,
	missingRuleType: NOT_TRACKED,
	relatedRules: [],
	actBy: null,
	newSincePreviousRun: false,
	regulation: {
		title: headline,
		sourcePublisher: "Ministry of Manpower",
		sourceUrl: null,
		quote: null,
		effectiveFrom,
		legalWeight: "LAW",
		status: "ANNOUNCED",
	},
	subjectKey: `ADVISORY:UPCOMING_CHANGE:reg-up-${index}:-`,
	decision: null,
});

/** A finding the product holds no rule for, shown only in the folded line. */
const outsideAdvisory = (index: number, headline: string): Advisory => ({
	advisoryId: `adv-out-${index}`,
	type: "FOR_YOUR_AWARENESS",
	priority: "LOW",
	headline,
	yours: null,
	law: null,
	message: null,
	suggestedAction: null,
	missingRuleType: NOT_TRACKED,
	relatedRules: [],
	actBy: null,
	newSincePreviousRun: false,
	regulation: null,
	subjectKey: `ADVISORY:FOR_YOUR_AWARENESS:reg-out-${index}:-`,
	decision: null,
});

/**
 * The model's finding on a rule no comparison covers: what code compares
 * the model no longer reports, so no card repeats a comparison.
 */
export const DISCREPANCY_ADVISORY: Advisory = {
	advisoryId: "adv-1",
	type: "DISCREPANCY",
	priority: "HIGH",
	headline: "Rest between shifts below guidance",
	yours: "8 hours",
	law: "11 hours",
	message: null,
	suggestedAction: "Raise the rest between shifts to 11 hours.",
	missingRuleType: null,
	relatedRules: [REST_BETWEEN_SHIFTS_RULE],
	actBy: "2027-01-31",
	newSincePreviousRun: true,
	regulation: {
		title: "Rest between shifts",
		sourcePublisher: "Ministry of Manpower",
		sourceUrl: "https://www.mom.gov.sg/employment-practices/hours-of-work",
		quote: "Give at least 11 hours of rest between two shifts.",
		effectiveFrom: null,
		legalWeight: "LAW",
		status: "IN_FORCE",
	},
	subjectKey: `ADVISORY:DISCREPANCY:reg-1:${REST_BETWEEN_SHIFTS_RULE.ruleId}`,
	decision: null,
};

/** A change to come with a figure, dated by its regulation. */
export const UPCOMING_ADVISORY: Advisory = {
	advisoryId: "adv-2",
	type: "UPCOMING_CHANGE",
	priority: "MEDIUM",
	headline: UPCOMING_HEADLINE,
	yours: null,
	law: "$1.50 an hour",
	message: null,
	suggestedAction: null,
	missingRuleType: NOT_TRACKED,
	relatedRules: [],
	actBy: null,
	newSincePreviousRun: false,
	regulation: {
		title: "Overtime pay",
		sourcePublisher: "Ministry of Manpower",
		sourceUrl: "https://www.mom.gov.sg/employment-practices/overtime",
		quote: null,
		effectiveFrom: "2027-07-01",
		legalWeight: "LAW",
		status: "ANNOUNCED",
	},
	subjectKey: "ADVISORY:UPCOMING_CHANGE:reg-2:-",
	decision: null,
};

/** A finding saved before headlines, so it reads as its message. */
export const OLDER_FINDING_ADVISORY: Advisory = {
	advisoryId: "adv-3",
	type: "FOR_YOUR_AWARENESS",
	priority: "LOW",
	headline: null,
	yours: null,
	law: null,
	message: AWARENESS_MESSAGE,
	suggestedAction: null,
	missingRuleType: null,
	relatedRules: [],
	actBy: null,
	newSincePreviousRun: false,
	regulation: null,
	subjectKey: "ADVISORY:FOR_YOUR_AWARENESS:reg-3:-",
	decision: null,
};

/**
 * The page's word-budget answer, after a quiet daily check: five
 * comparisons (two differ, two match, one the company has not set); three
 * changes to come, one without a figure; and two findings handled outside
 * Horaion. No card: see `WITH_CARDS_FIXTURE`.
 */
export const ADVISORIES_FIXTURE: Advisories = {
	run: SUCCEEDED_RUN,
	overallNote: OVERALL_NOTE,
	advisories: [
		UPCOMING_ADVISORY,
		...OUTSIDE_HEADLINES.map((headline, index) =>
			outsideAdvisory(index + 1, headline)
		),
		upcomingAdvisory(1, HOLIDAYS_HEADLINE, "11 dates", "2027-01-01"),
		upcomingAdvisory(2, WAGE_HEADLINE, null, "2027-07-01"),
	],
	latestCheck: { checkedOn: "2026-12-17", result: "NO_CHANGE" },
	latestRun: SUCCEEDED_RUN,
	industrySet: true,
	researchInProgress: false,
	comparisons: [
		BREAK_COMPARISON,
		DAILY_HOURS_COMPARISON,
		OVERTIME_COMPARISON,
		REST_DAYS_COMPARISON,
		LONGEST_RUN_COMPARISON,
	],
	dailyCheckFrom: "06:00",
	dailyCheckZone: "Asia/Singapore",
};

/** The same answer with the model's other findings as cards under Also worth a look. */
export const WITH_CARDS_FIXTURE: Advisories = {
	...ADVISORIES_FIXTURE,
	advisories: [
		DISCREPANCY_ADVISORY,
		...ADVISORIES_FIXTURE.advisories,
		OLDER_FINDING_ADVISORY,
	],
};

/** A decision to look at the break later, until the given day. */
export const LATER_DECISION = {
	decisionId: "dec-1",
	decision: "LATER",
	decidedAt: "2026-12-17T03:00:00Z",
	until: "2027-01-16",
} as const satisfies NonNullable<AdvisoryComparison["decision"]>;

/** A company whose industry is set but that has never been compared or checked. */
export const NOTHING_YET_FIXTURE: Advisories = {
	run: null,
	overallNote: null,
	advisories: [],
	latestCheck: null,
	latestRun: null,
	industrySet: true,
	researchInProgress: false,
	comparisons: [],
	dailyCheckFrom: null,
	dailyCheckZone: null,
};
