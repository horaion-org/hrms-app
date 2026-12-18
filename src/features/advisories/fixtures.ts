import type { Advisories, AdvisoryRun } from "@/features/advisories/api";

/*
 * API-shaped answers for tests and stories. The model's text is kept short
 * and its words are counted, so the page test can hold the page's own words
 * to their budget: ADVISORIES_FIXTURE_MODEL_WORDS is the overall note plus
 * the three messages (the folds that hold the rest start closed).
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
/** 7 words. */
const DISCREPANCY_MESSAGE = "Your daily limit is above the law.";
/** 6 words. */
const UPCOMING_MESSAGE = "The overtime rate rises next July.";
/** 5 words. */
const AWARENESS_MESSAGE = "Sick leave needs a certificate.";

/** The model's words the page shows with every fold closed. */
export const ADVISORIES_FIXTURE_MODEL_WORDS = 8 + 7 + 6 + 5;

/** Three advisories, one of each type, after a quiet daily check. */
export const ADVISORIES_FIXTURE: Advisories = {
	run: SUCCEEDED_RUN,
	overallNote: OVERALL_NOTE,
	advisories: [
		{
			advisoryId: "adv-1",
			type: "DISCREPANCY",
			priority: "HIGH",
			message: DISCREPANCY_MESSAGE,
			suggestedAction: "Lower the daily limit to 12 hours.",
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
			message: UPCOMING_MESSAGE,
			suggestedAction: null,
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
			message: AWARENESS_MESSAGE,
			suggestedAction: null,
			actBy: null,
			newSincePreviousRun: false,
			regulation: null,
		},
	],
	latestCheck: { checkedOn: "2026-12-17", result: "NO_CHANGE" },
	latestRun: SUCCEEDED_RUN,
	industrySet: true,
};

/** A company whose industry is set but that has never been compared or checked. */
export const NOTHING_YET_FIXTURE: Advisories = {
	run: null,
	overallNote: null,
	advisories: [],
	latestCheck: null,
	latestRun: null,
	industrySet: true,
};
