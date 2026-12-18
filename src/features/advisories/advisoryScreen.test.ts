import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import type {
	Advisories,
	Advisory,
	AdvisoryRelatedRule,
} from "@/features/advisories/api";
import {
	advisoryGroupsOf,
	checkLineOf,
	emptyStateOf,
	formatAdvisoryDate,
	minutesToWait,
	ruleLabelOf,
	ruleLink,
	runNoticeOf,
} from "@/features/advisories/advisoryScreen";
import {
	ADVISORIES_FIXTURE,
	FAILED_RUN,
	NOTHING_YET_FIXTURE,
	PENDING_RUN,
	SUCCEEDED_RUN,
	WORK_POLICY_RULE,
} from "@/features/advisories/fixtures";

const advisoryOf = (advisoryId: string, type: Advisory["type"]): Advisory => ({
	advisoryId,
	type,
	priority: "LOW",
	headline: "A finding",
	yours: null,
	law: null,
	message: null,
	suggestedAction: null,
	missingRuleType: null,
	relatedRules: [],
	actBy: null,
	newSincePreviousRun: false,
	regulation: null,
	subjectKey: `ADVISORY:${type}:${advisoryId}:-`,
	decision: null,
});

describe("advisoryGroupsOf", () => {
	it("groups by type in the page's order, keeping the API's order inside a group", () => {
		const groups = advisoryGroupsOf([
			advisoryOf("a", "FOR_YOUR_AWARENESS"),
			advisoryOf("b", "DISCREPANCY"),
			advisoryOf("c", "DISCREPANCY"),
		]);

		expect(
			groups.map((group) => [
				group.type,
				group.advisories.map((advisory) => advisory.advisoryId),
			])
		).toEqual([
			["DISCREPANCY", ["b", "c"]],
			["FOR_YOUR_AWARENESS", ["a"]],
		]);
	});

	it("puts a type a newer API adds under For your awareness", () => {
		expect(advisoryGroupsOf([advisoryOf("a", "UNKNOWN")])).toEqual([
			{ type: "FOR_YOUR_AWARENESS", advisories: [advisoryOf("a", "UNKNOWN")] },
		]);
	});

	it("lists no group when there are no advisories", () => {
		expect(advisoryGroupsOf([])).toEqual([]);
	});
});

describe("runNoticeOf", () => {
	it.each([
		["a pending run", PENDING_RUN, { kind: "running" }],
		[
			"a running run",
			{ ...PENDING_RUN, status: "RUNNING" },
			{ kind: "running" },
		],
		[
			"a failed run",
			FAILED_RUN,
			{ kind: "failed", failure: "MODEL_UNAVAILABLE" },
		],
		[
			"a failed run without a reason",
			{ ...FAILED_RUN, failure: null },
			{ kind: "failed", failure: "UNKNOWN" },
		],
		["a succeeded run", SUCCEEDED_RUN, undefined],
		["no run", null, undefined],
	] as const)("words %s", (_, run, notice) => {
		expect(runNoticeOf(run)).toEqual(notice);
	});
});

describe("emptyStateOf", () => {
	const nothing: Advisories = NOTHING_YET_FIXTURE;

	it.each([
		["there are advisories", ADVISORIES_FIXTURE, undefined],
		[
			"a run succeeded with none, even without industrySet",
			{ ...nothing, run: SUCCEEDED_RUN, industrySet: false },
			"noAdvisories",
		],
		[
			"no industry is set, before any regulation state",
			{
				...nothing,
				industrySet: false,
				latestCheck: {
					checkedOn: "2026-12-17",
					result: "NO_REGULATIONS_TO_COMPARE",
				},
			},
			"noIndustry",
		],
		[
			"the check found no regulations",
			{
				...nothing,
				latestCheck: {
					checkedOn: "2026-12-17",
					result: "NO_REGULATIONS_TO_COMPARE",
				},
			},
			"noRegulations",
		],
		[
			"the research has not ended",
			{
				...nothing,
				latestCheck: { checkedOn: "2026-12-17", result: "RESEARCH_NOT_DONE" },
			},
			"noRegulations",
		],
		[
			"the latest run had no regulations to compare",
			{
				...nothing,
				latestRun: { ...FAILED_RUN, failure: "NO_REGULATIONS_TO_COMPARE" },
			},
			"noRegulations",
		],
		[
			"research is in progress and there are no regulations yet",
			{
				...nothing,
				researchInProgress: true,
				latestCheck: { checkedOn: "2026-12-17", result: "RESEARCH_NOT_DONE" },
			},
			"researching",
		],
		["nothing has been checked", nothing, "notCheckedYet"],
	] as const)("is right when %s", (_, advisories, state) => {
		expect(emptyStateOf(advisories)).toBe(state);
	});
});

/** One related rule of each kind, all in Orchard's Kitchen (b-1, d-1) where they have a department. */
const RULE_ID = "5d11a350-0928-4eab-8367-845c063bab2f";
const KITCHEN = {
	departmentId: "d-1",
	departmentName: "Kitchen",
	branchId: "b-1",
};
const TERMS_RULE: AdvisoryRelatedRule = {
	...WORK_POLICY_RULE,
	kind: "EMPLOYMENT_TERMS",
	name: "Full time",
	level: null,
};
const SHIFT_RULE: AdvisoryRelatedRule = {
	...WORK_POLICY_RULE,
	...KITCHEN,
	kind: "SHIFT",
	name: "Morning",
	level: null,
};
const DEPARTMENT_RULE: AdvisoryRelatedRule = {
	...WORK_POLICY_RULE,
	...KITCHEN,
	level: "DEPARTMENT",
};

describe("ruleLink", () => {
	it.each([
		[
			"employment terms",
			TERMS_RULE,
			{
				to: "/settings",
				search: { section: "employment", terms: RULE_ID },
			},
		],
		[
			"a shift",
			SHIFT_RULE,
			{
				to: "/scheduling",
				search: {
					view: "shifts",
					branch: "b-1",
					department: "d-1",
					shift: RULE_ID,
				},
			},
		],
		[
			"a work policy constraint",
			WORK_POLICY_RULE,
			{ to: "/settings", search: { section: "scheduling", rule: RULE_ID } },
		],
		[
			"a department constraint",
			DEPARTMENT_RULE,
			{
				to: "/scheduling",
				search: {
					view: "constraints",
					branch: "b-1",
					department: "d-1",
					rule: RULE_ID,
				},
			},
		],
		[
			"a shift whose Branch is not sent",
			{ ...SHIFT_RULE, branchId: null },
			{
				to: "/scheduling",
				search: { view: "shifts", department: "d-1", shift: RULE_ID },
			},
		],
		[
			"a department constraint whose Branch is not sent",
			{ ...DEPARTMENT_RULE, branchId: null },
			{
				to: "/scheduling",
				search: { view: "constraints", department: "d-1", rule: RULE_ID },
			},
		],
	] as const)("opens %s on its own screen", (_, rule, link) => {
		expect(ruleLink(rule)).toEqual(link);
	});

	it.each([
		["a rule that no longer exists", { ...WORK_POLICY_RULE, name: null }],
		["a shift without its department", { ...SHIFT_RULE, departmentId: null }],
		[
			"a department constraint without its department",
			{ ...DEPARTMENT_RULE, departmentId: null },
		],
		["a constraint without a level", { ...WORK_POLICY_RULE, level: null }],
		["a kind a newer API adds", { ...TERMS_RULE, kind: "UNKNOWN" }],
	] as const)("has no link for %s", (_, rule) => {
		expect(ruleLink(rule)).toBeUndefined();
	});
});

describe("ruleLabelOf", () => {
	/** Echoes the key, so the test sees which place was named. */
	const t = ((key: string) => key) as unknown as TFunction;

	it.each([
		[WORK_POLICY_RULE, "advisories.rule.places.workPolicy · Most hours a day"],
		[
			DEPARTMENT_RULE,
			"advisories.rule.places.constraints · Kitchen · Most hours a day",
		],
		[SHIFT_RULE, "advisories.rule.places.shifts · Kitchen · Morning"],
		[TERMS_RULE, "advisories.rule.places.employmentTerms · Full time"],
		[{ ...WORK_POLICY_RULE, name: null }, "advisories.rule.gone"],
		[{ ...TERMS_RULE, kind: "UNKNOWN" }, "Full time"],
	] as const)("labels %o as %s", (rule, label) => {
		expect(ruleLabelOf(rule, t)).toBe(label);
	});
});

describe("checkLineOf", () => {
	it("words a quiet check with the end of the run it compared with", () => {
		expect(checkLineOf(ADVISORIES_FIXTURE)).toEqual({
			result: "NO_CHANGE",
			checkedOn: "2026-12-17",
			since: "2026-12-16T01:04:00Z",
		});
	});

	it("reads a quiet check without a succeeded run plainly", () => {
		expect(
			checkLineOf({
				...NOTHING_YET_FIXTURE,
				latestCheck: { checkedOn: "2026-12-17", result: "NO_CHANGE" },
			})
		).toEqual({ result: "UNKNOWN", checkedOn: "2026-12-17", since: undefined });
	});

	it("keeps any other result with its day", () => {
		expect(
			checkLineOf({
				...ADVISORIES_FIXTURE,
				latestCheck: { checkedOn: "2026-12-18", result: "RUN_STARTED" },
			})
		).toEqual({
			result: "RUN_STARTED",
			checkedOn: "2026-12-18",
			since: undefined,
		});
	});

	it("has no line before the first daily check", () => {
		expect(checkLineOf(NOTHING_YET_FIXTURE)).toBeUndefined();
	});
});

describe("minutesToWait", () => {
	it.each([
		[1, 1],
		[60, 1],
		[61, 2],
		[600, 10],
		[undefined, undefined],
	])("waits %s seconds as %s minutes", (seconds, minutes) => {
		expect(minutesToWait(seconds)).toBe(minutes);
	});
});

describe("formatAdvisoryDate", () => {
	it("shows an ISO date as its own day, with the year", () => {
		expect(formatAdvisoryDate("2027-01-31", "en-GB")).toBe("31 Jan 2027");
	});

	it("shows an instant on the person's calendar", () => {
		expect(formatAdvisoryDate("2026-12-16T12:00:00Z", "en-GB")).toBe(
			"16 Dec 2026"
		);
	});
});
