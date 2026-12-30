import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { envelope, stubApi } from "@/common/testing/stubApi";
import {
	advisoriesQuery,
	advisoryRunQuery,
	clearAdvisoryDecision,
	fetchAdvisories,
	isOpenRun,
	setAdvisoryDecision,
	type Advisories,
	type Advisory,
	type AdvisoryRun,
} from "@/features/advisories/api";
import {
	ADVISORIES_FIXTURE,
	BREAK_COMPARISON,
	DISCREPANCY_ADVISORY,
	FAILED_RUN,
	LATER_DECISION,
	MORNING_SHIFT_RULE,
	NOTHING_YET_FIXTURE,
	PENDING_RUN,
	SUCCEEDED_RUN,
	WITH_CARDS_FIXTURE,
	WORK_POLICY_RULE,
} from "@/features/advisories/fixtures";

const ADVISORIES = "/api/v1/companies/c-1/advisories";

beforeEach(() => {
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
});
afterEach(() => {
	resetApiClient();
	vi.unstubAllGlobals();
});

/** Answers the advisories with the fixture, changed as given. */
const answer = (changes: Record<string, unknown>): void => {
	stubApi({
		[`GET ${ADVISORIES}`]: {
			status: 200,
			body: envelope({ ...ADVISORIES_FIXTURE, ...changes }),
		},
	});
};

/** The discrepancy, changed as given. */
const firstAdvisory = (
	changes: Record<string, unknown>
): Record<string, unknown> => ({
	...DISCREPANCY_ADVISORY,
	...changes,
});

describe("advisories client", () => {
	it("reads the advisories as sent", async () => {
		answer({ advisories: WITH_CARDS_FIXTURE.advisories });
		expect(await fetchAdvisories("c-1")).toEqual(WITH_CARDS_FIXTURE);
	});

	it("reads codes a newer API adds as UNKNOWN", async () => {
		answer({
			advisories: [firstAdvisory({ type: "NEW_KIND", priority: "URGENT" })],
			latestCheck: { checkedOn: "2026-12-17", result: "SKIPPED" },
			latestRun: { ...FAILED_RUN, status: "CANCELLED", failure: "QUOTA" },
		});

		const read = await fetchAdvisories("c-1");

		expect(read.advisories[0]).toMatchObject({
			type: "UNKNOWN",
			priority: "UNKNOWN",
		});
		expect(read.latestCheck?.result).toBe("UNKNOWN");
		expect(read.latestRun).toMatchObject({
			status: "UNKNOWN",
			failure: "UNKNOWN",
		});
	});

	it.each([
		["a script", "javascript:alert(1)"],
		["plain http", "http://www.mom.gov.sg/hours"],
		["no address", "not a link"],
	])(
		"keeps the advisory but drops a source link that is %s",
		async (_, sourceUrl) => {
			const regulation = DISCREPANCY_ADVISORY.regulation;
			answer({
				advisories: [
					firstAdvisory({ regulation: { ...regulation, sourceUrl } }),
				],
			});

			const read = await fetchAdvisories("c-1");

			expect(read.advisories[0]?.regulation).toMatchObject({
				title: "Rest between shifts",
				sourceUrl: null,
			});
		}
	);

	it("reads an answer without the newer fields as no source, no latest run, no industry, no research, no comparisons, no decisions and no daily start", async () => {
		const older: Partial<Advisories> = { ...ADVISORIES_FIXTURE };
		delete older.latestRun;
		delete older.industrySet;
		delete older.researchInProgress;
		delete older.comparisons;
		delete older.dailyCheckFrom;
		delete older.dailyCheckZone;
		older.advisories = ADVISORIES_FIXTURE.advisories.map((advisory) => {
			const withoutNewer: Partial<Advisory> = { ...advisory };
			delete withoutNewer.regulation;
			delete withoutNewer.subjectKey;
			delete withoutNewer.decision;
			return withoutNewer as Advisory;
		});
		stubApi({
			[`GET ${ADVISORIES}`]: { status: 200, body: envelope(older) },
		});

		const read = await fetchAdvisories("c-1");

		expect(read.latestRun).toBeNull();
		expect(read.industrySet).toBe(false);
		expect(read.researchInProgress).toBe(false);
		expect(read.comparisons).toEqual([]);
		expect(read.dailyCheckFrom).toBeNull();
		expect(read.dailyCheckZone).toBeNull();
		for (const advisory of read.advisories) {
			expect(advisory).toMatchObject({
				regulation: null,
				subjectKey: null,
				decision: null,
			});
		}
	});

	it("reads an advisory saved before headlines as its message, with no figures and no related rules", async () => {
		answer({
			advisories: [
				{
					advisoryId: "adv-old",
					type: "DISCREPANCY",
					priority: "HIGH",
					message: "Your daily limit is above the law.",
					suggestedAction: null,
					actBy: null,
					newSincePreviousRun: false,
				},
			],
		});

		const read = await fetchAdvisories("c-1");

		expect(read.advisories[0]).toMatchObject({
			headline: null,
			yours: null,
			law: null,
			message: "Your daily limit is above the law.",
			missingRuleType: null,
			relatedRules: [],
		});
	});

	it("reads a related rule without its Branch, from an API that does not send it yet, as none", async () => {
		const withoutBranch: Partial<typeof WORK_POLICY_RULE> = {
			...WORK_POLICY_RULE,
			level: "DEPARTMENT",
			departmentId: "d-1",
			departmentName: "Kitchen",
		};
		delete withoutBranch.branchId;
		answer({
			advisories: [firstAdvisory({ relatedRules: [withoutBranch] })],
		});

		const read = await fetchAdvisories("c-1");

		expect(read.advisories[0]?.relatedRules[0]?.branchId).toBeNull();
	});

	it("reads a related rule's codes a newer API adds as UNKNOWN, and a level it adds as none", async () => {
		answer({
			advisories: [
				firstAdvisory({
					relatedRules: [
						{
							...WORK_POLICY_RULE,
							kind: "LEAVE_TYPE",
							relation: "CONTRADICTS",
							level: "BRANCH",
						},
					],
				}),
			],
		});

		const read = await fetchAdvisories("c-1");

		expect(read.advisories[0]?.relatedRules).toEqual([
			{
				...WORK_POLICY_RULE,
				kind: "UNKNOWN",
				relation: "UNKNOWN",
				level: null,
			},
		]);
	});

	it("reads a comparison's codes a newer API adds as UNKNOWN, and an expired or odd decision as none", async () => {
		answer({
			comparisons: [
				{
					...BREAK_COMPARISON,
					key: "MOST_NIGHT_SHIFTS",
					status: "UNCLEAR",
					unit: "WEEKS",
					bound: "EXACTLY",
					decision: { decision: "LATER" },
				},
			],
		});

		const read = await fetchAdvisories("c-1");

		expect(read.comparisons[0]).toMatchObject({
			key: "UNKNOWN",
			status: "UNKNOWN",
			unit: "UNKNOWN",
			bound: "UNKNOWN",
			decision: null,
		});
	});

	it("keeps a comparison but drops a law link that is not https", async () => {
		answer({
			comparisons: [{ ...BREAK_COMPARISON, sourceUrl: "http://mom.gov.sg" }],
		});

		const read = await fetchAdvisories("c-1");

		expect(read.comparisons[0]?.sourceUrl).toBeNull();
	});

	it.each([
		["left out", undefined],
		["a newer API adds", "BY_LAW"],
	])(
		"reads a regulation's weight and status %s as UNKNOWN",
		async (_, code) => {
			const regulation = DISCREPANCY_ADVISORY.regulation;
			answer({
				advisories: [
					firstAdvisory({
						regulation: { ...regulation, legalWeight: code, status: code },
					}),
				],
			});

			const read = await fetchAdvisories("c-1");

			expect(read.advisories[0]?.regulation).toMatchObject({
				legalWeight: "UNKNOWN",
				status: "UNKNOWN",
			});
		}
	);

	it.each([
		["left out", undefined],
		["of the wrong type", "many"],
	])("reads a run's counts %s as none", async (_, count) => {
		answer({
			run: {
				...SUCCEEDED_RUN,
				rulesCompared: count,
				regulationItemsCompared: count,
			},
		});

		expect((await fetchAdvisories("c-1")).run).toMatchObject({
			rulesCompared: null,
			regulationItemsCompared: null,
		});
	});

	it.each([
		["left out", undefined, undefined],
		["of the wrong type", 38, "8 hours"],
	])(
		"reads a comparison's citation and a shift's length %s as none",
		async (_, sourceLabel, lengthMinutes) => {
			answer({
				comparisons: [
					{
						...BREAK_COMPARISON,
						sourceLabel,
						rules: [{ ...MORNING_SHIFT_RULE, lengthMinutes }],
					},
				],
			});

			const [comparison] = (await fetchAdvisories("c-1")).comparisons;

			expect(comparison?.sourceLabel).toBeNull();
			expect(comparison?.rules[0]?.lengthMinutes).toBeNull();
		}
	);

	it("reads a daily start that is not a time of day as none", async () => {
		answer({ dailyCheckFrom: "6am" });

		expect((await fetchAdvisories("c-1")).dailyCheckFrom).toBeNull();
	});

	it("records a decision with a PUT of the subject and the decision", async () => {
		const calls = stubApi({
			[`PUT ${ADVISORIES}/decisions`]: {
				status: 200,
				body: envelope(LATER_DECISION),
			},
		});

		expect(
			await setAdvisoryDecision("c-1", BREAK_COMPARISON.subjectKey, "LATER")
		).toEqual(LATER_DECISION);
		expect(calls[0]?.body).toEqual({
			subjectKey: BREAK_COMPARISON.subjectKey,
			decision: "LATER",
		});
	});

	it("undoes a decision with a DELETE on its id", async () => {
		const calls = stubApi({
			[`DELETE ${ADVISORIES}/decisions/dec-1`]: { status: 204 },
		});

		await clearAdvisoryDecision("c-1", "dec-1");

		expect(calls).toHaveLength(1);
	});
});

describe("isOpenRun", () => {
	it("is open while pending or running, and not once ended or absent", () => {
		expect(isOpenRun(PENDING_RUN)).toBe(true);
		expect(isOpenRun({ ...PENDING_RUN, status: "RUNNING" })).toBe(true);
		expect(isOpenRun(SUCCEEDED_RUN)).toBe(false);
		expect(isOpenRun(FAILED_RUN)).toBe(false);
		expect(isOpenRun(null)).toBe(false);
	});
});

describe("advisoryRunQuery", () => {
	it("reads a run again every ten seconds while it is open, and stops once it ended", () => {
		const { refetchInterval } = advisoryRunQuery("c-1", "run-2", true);
		const intervalFor = (data: AdvisoryRun): unknown =>
			typeof refetchInterval === "function"
				? refetchInterval({ state: { data } } as unknown as Parameters<
						typeof refetchInterval
					>[0])
				: refetchInterval;

		expect(intervalFor(PENDING_RUN)).toBe(10_000);
		expect(intervalFor({ ...PENDING_RUN, status: "RUNNING" })).toBe(10_000);
		expect(intervalFor(SUCCEEDED_RUN)).toBe(false);
		expect(intervalFor(FAILED_RUN)).toBe(false);
	});
});

describe("advisoriesQuery", () => {
	it("reads the advisories again every thirty seconds while research is in progress, and stops once it ended", () => {
		const { refetchInterval } = advisoriesQuery("c-1");
		const intervalFor = (data: Advisories | undefined): unknown =>
			typeof refetchInterval === "function"
				? refetchInterval({ state: { data } } as unknown as Parameters<
						typeof refetchInterval
					>[0])
				: refetchInterval;

		expect(
			intervalFor({ ...NOTHING_YET_FIXTURE, researchInProgress: true })
		).toBe(30_000);
		expect(intervalFor(NOTHING_YET_FIXTURE)).toBe(false);
		expect(intervalFor(undefined)).toBe(false);
	});
});
