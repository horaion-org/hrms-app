import {
	NOT_TRACKED,
	type Advisories,
	type AdvisoryRelatedRule,
	type AdvisoryRun,
} from "@/features/advisories/api";

/*
 * API-shaped answers for tests and stories. The model's text and the rule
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
};

/** A run saved and waiting for the task. */
export const PENDING_RUN: AdvisoryRun = {
	runId: "run-2",
	status: "PENDING",
	failure: null,
	requestedAt: "2026-12-18T02:00:00Z",
	finishedAt: null,
};

/** A run that ended without advisories because the model could not be reached. */
export const FAILED_RUN: AdvisoryRun = {
	runId: "run-2",
	status: "FAILED",
	failure: "MODEL_UNAVAILABLE",
	requestedAt: "2026-12-18T02:00:00Z",
	finishedAt: "2026-12-18T02:01:00Z",
};

/** 8 words. */
const OVERALL_NOTE = "One rule differs and one change is coming.";
/** 5 words, then 2 and 2 for the figures. */
const DISCREPANCY_HEADLINE = "Daily limit above the law";
/** 5 words. */
const UPCOMING_HEADLINE = "Overtime rate rises next July";
/** 5 words: an advisory saved before headlines. */
const AWARENESS_MESSAGE = "Sick leave needs a certificate.";

/** The model's words the page shows with every fold closed: the note, the headlines, the figures and the older message. */
export const ADVISORIES_FIXTURE_MODEL_WORDS = 8 + 5 + 2 + 2 + 5 + 5;

/** A work policy rule the discrepancy differs from: its name is the company's own text. */
export const WORK_POLICY_RULE: AdvisoryRelatedRule = {
	kind: "CONSTRAINT",
	ruleId: "5d11a350-0928-4eab-8367-845c063bab2f",
	relation: "DIFFERS",
	name: "Most hours a day",
	level: "COMPANY",
	departmentId: null,
	departmentName: null,
	branchId: null,
};

/** The rule names the page shows, in words: the company's own text, not the model's. */
export const ADVISORIES_FIXTURE_RULE_NAME_WORDS = 4;

/** Three advisories, one of each type, after a quiet daily check. */
export const ADVISORIES_FIXTURE: Advisories = {
	run: SUCCEEDED_RUN,
	overallNote: OVERALL_NOTE,
	advisories: [
		{
			advisoryId: "adv-1",
			type: "DISCREPANCY",
			priority: "HIGH",
			headline: DISCREPANCY_HEADLINE,
			yours: "14 hours",
			law: "12 hours",
			message: null,
			suggestedAction: "Lower the daily limit to 12 hours.",
			missingRuleType: null,
			relatedRules: [WORK_POLICY_RULE],
			actBy: "2027-01-31",
			newSincePreviousRun: true,
			regulation: {
				title: "Maximum daily hours",
				sourcePublisher: "Ministry of Manpower",
				sourceUrl: "https://www.mom.gov.sg/employment-practices/hours-of-work",
				quote: "An employee shall not work more than 12 hours in any one day.",
			},
		},
		{
			advisoryId: "adv-2",
			type: "UPCOMING_CHANGE",
			priority: "MEDIUM",
			headline: UPCOMING_HEADLINE,
			yours: null,
			law: null,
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
			},
		},
		{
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
		},
	],
	latestCheck: { checkedOn: "2026-12-17", result: "NO_CHANGE" },
	latestRun: SUCCEEDED_RUN,
	industrySet: true,
	researchInProgress: false,
};

/** A company whose industry is set but that has never been compared or checked. */
export const NOTHING_YET_FIXTURE: Advisories = {
	run: null,
	overallNote: null,
	advisories: [],
	latestCheck: null,
	latestRun: null,
	industrySet: true,
	researchInProgress: false,
};
