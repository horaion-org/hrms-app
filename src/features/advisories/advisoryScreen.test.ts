import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import {
	NOT_TRACKED,
	type Advisories,
	type Advisory,
	type AdvisoryComparison,
	type AdvisoryRelatedRule,
} from "@/features/advisories/api";
import {
	advisoryGroupsOf,
	advisorySectionsOf,
	checkLineOf,
	comingUpDateOf,
	comparisonActionOf,
	comparisonLawOf,
	comparisonNameOf,
	comparisonPlaceOf,
	comparisonYoursOf,
	decisionWordsOf,
	emptyStateOf,
	formatAdvisoryDate,
	formatCheckDate,
	minutesToWait,
	ruleLabelOf,
	ruleLink,
	runNoticeOf,
	standingCountsOf,
} from "@/features/advisories/advisoryScreen";
import {
	ADVISORIES_FIXTURE,
	BREAK_COMPARISON,
	DAILY_HOURS_COMPARISON,
	DISCREPANCY_ADVISORY,
	FAILED_RUN,
	LATER_DECISION,
	LONGEST_RUN_COMPARISON,
	MORNING_SHIFT_RULE,
	NOTHING_YET_FIXTURE,
	OVERTIME_COMPARISON,
	PENDING_RUN,
	SUCCEEDED_RUN,
	UPCOMING_ADVISORY,
	WITH_CARDS_FIXTURE,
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

/** The app's English, so a test reads the words a person sees. */
const english = authTestI18n.t.bind(authTestI18n) as unknown as TFunction;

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

describe("formatCheckDate", () => {
	it("shows the day of the check without the year", () => {
		expect(formatCheckDate("2026-12-17", "en-GB")).toBe("17 Dec");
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

describe("advisorySectionsOf", () => {
	const upcoming = (advisoryId: string, actBy: string | null): Advisory => ({
		...advisoryOf(advisoryId, "UPCOMING_CHANGE"),
		actBy,
	});

	it("splits the fixture into the page's sections", () => {
		const sections = advisorySectionsOf(WITH_CARDS_FIXTURE);
		const ids = (list: Array<Advisory>): Array<string> =>
			list.map((advisory) => advisory.advisoryId);

		expect(sections.comparisons).toEqual(ADVISORIES_FIXTURE.comparisons);
		expect(ids(sections.comingUp)).toEqual(["adv-up-1", "adv-2", "adv-up-2"]);
		expect(ids(sections.alsoWorthALook)).toEqual(["adv-1", "adv-3"]);
		expect(ids(sections.handledOutside)).toEqual(["adv-out-1", "adv-out-2"]);
		expect(sections.decidedComparisons).toEqual([]);
		expect(sections.decidedAdvisories).toEqual([]);
	});

	it("keeps a change to come under Coming up even when it is not tracked", () => {
		const change = {
			...upcoming("a", null),
			missingRuleType: NOT_TRACKED,
		};

		const sections = advisorySectionsOf({
			...NOTHING_YET_FIXTURE,
			advisories: [change],
		});

		expect(sections.comingUp).toEqual([change]);
		expect(sections.handledOutside).toEqual([]);
	});

	it("keeps a finding with a type that could hold it as a card", () => {
		const finding = {
			...advisoryOf("a", "DISCREPANCY"),
			missingRuleType: "REST_BETWEEN_SHIFTS",
		};

		expect(
			advisorySectionsOf({ ...NOTHING_YET_FIXTURE, advisories: [finding] })
				.alsoWorthALook
		).toEqual([finding]);
	});

	it("orders changes to come soonest first, the regulation's date standing in for a missing act-by, undated last", () => {
		const byRegulation: Advisory = {
			...upcoming("by-regulation", null),
			regulation: {
				title: "Rate",
				sourcePublisher: "MOM",
				sourceUrl: null,
				quote: null,
				effectiveFrom: "2027-03-01",
			},
		};

		const sections = advisorySectionsOf({
			...NOTHING_YET_FIXTURE,
			advisories: [
				upcoming("undated", null),
				upcoming("july", "2027-07-01"),
				byRegulation,
				upcoming("january", "2027-01-01"),
			],
		});

		expect(sections.comingUp.map((advisory) => advisory.advisoryId)).toEqual([
			"january",
			"by-regulation",
			"july",
			"undated",
		]);
	});

	it("moves a decided comparison and a decided card to Decided", () => {
		const decidedBreak = { ...BREAK_COMPARISON, decision: LATER_DECISION };
		const decidedCard = {
			...advisoryOf("a", "DISCREPANCY"),
			decision: LATER_DECISION,
		};

		const sections = advisorySectionsOf({
			...NOTHING_YET_FIXTURE,
			comparisons: [decidedBreak, OVERTIME_COMPARISON],
			advisories: [decidedCard],
		});

		expect(sections.comparisons).toEqual([OVERTIME_COMPARISON]);
		expect(sections.decidedComparisons).toEqual([decidedBreak]);
		expect(sections.alsoWorthALook).toEqual([]);
		expect(sections.decidedAdvisories).toEqual([decidedCard]);
	});

	it("leaves out a comparison whose key or status a newer API adds", () => {
		expect(
			advisorySectionsOf({
				...NOTHING_YET_FIXTURE,
				comparisons: [
					{ ...OVERTIME_COMPARISON, key: "UNKNOWN" },
					{ ...OVERTIME_COMPARISON, status: "UNKNOWN" },
				],
			}).comparisons
		).toEqual([]);
	});
});

describe("standingCountsOf", () => {
	it("counts what differs and the model's discrepancies to fix, the changes to come and the matches", () => {
		expect(standingCountsOf(advisorySectionsOf(WITH_CARDS_FIXTURE))).toEqual({
			toFix: 3,
			comingUp: 3,
			matches: 2,
		});
	});

	it("takes decided items out of the count to fix, and keeps a decided match a match", () => {
		const counts = standingCountsOf(
			advisorySectionsOf({
				...ADVISORIES_FIXTURE,
				comparisons: [
					{ ...BREAK_COMPARISON, decision: LATER_DECISION },
					DAILY_HOURS_COMPARISON,
					{ ...OVERTIME_COMPARISON, decision: LATER_DECISION },
				],
				advisories: [
					{ ...DISCREPANCY_ADVISORY, decision: LATER_DECISION },
					...ADVISORIES_FIXTURE.advisories,
				],
			})
		);

		expect(counts).toEqual({ toFix: 1, comingUp: 3, matches: 1 });
	});

	it("does not count a discrepancy handled outside Horaion as to fix", () => {
		const counts = standingCountsOf(
			advisorySectionsOf({
				...NOTHING_YET_FIXTURE,
				advisories: [
					{
						...advisoryOf("a", "DISCREPANCY"),
						missingRuleType: NOT_TRACKED,
					},
				],
			})
		);

		expect(counts.toFix).toBe(0);
	});
});

describe("a comparison's words", () => {
	it.each([
		["the break that differs", BREAK_COMPARISON, "None", "By 6 hours"],
		[
			"a limit that differs",
			DAILY_HOURS_COMPARISON,
			"14 hours",
			"At most 12 hours",
		],
		["a rule not set", LONGEST_RUN_COMPARISON, "None", "At most 12 days"],
		[
			"a break that matches",
			{ ...BREAK_COMPARISON, status: "MATCHES" },
			"In place",
			"By 6 hours",
		],
		[
			"a rest day rule, limited from below",
			{
				...OVERTIME_COMPARISON,
				key: "REST_DAYS_A_WEEK",
				yours: 1,
				law: 1,
				unit: "DAYS",
				bound: "AT_LEAST",
			},
			"1 day",
			"At least 1 day",
		],
		[
			"a unit and bound a newer API adds",
			{ ...OVERTIME_COMPARISON, unit: "UNKNOWN", bound: "UNKNOWN" },
			"72",
			"72",
		],
	] as const)("words yours and the law for %s", (_, comparison, yours, law) => {
		expect(comparisonYoursOf(comparison, english)).toBe(yours);
		expect(comparisonLawOf(comparison, english)).toBe(law);
	});

	it("names the rule from its key", () => {
		expect(comparisonNameOf(DAILY_HOURS_COMPARISON, english)).toBe(
			"Hours a day"
		);
	});
});

describe("comparisonPlaceOf", () => {
	it.each<[string, AdvisoryComparison, string | undefined]>([
		["shifts in one department", BREAK_COMPARISON, "Shifts · Kitchen"],
		[
			"shifts across departments",
			{
				...BREAK_COMPARISON,
				rules: [
					MORNING_SHIFT_RULE,
					{ ...MORNING_SHIFT_RULE, departmentName: "Housekeeping" },
				],
			},
			"Shifts",
		],
		["a work policy rule", DAILY_HOURS_COMPARISON, "Work policy"],
		["no rule", LONGEST_RUN_COMPARISON, undefined],
	])("places %s", (_, comparison, place) => {
		expect(comparisonPlaceOf(comparison, english)).toBe(place);
	});
});

describe("comparisonActionOf", () => {
	const shiftLink = {
		to: "/scheduling",
		search: {
			view: "shifts",
			branch: "b-1",
			department: "d-1",
			shift: MORNING_SHIFT_RULE.ruleId,
		},
	};
	const workPolicyRuleLink = (ruleId: string): object => ({
		to: "/settings",
		search: { section: "scheduling", rule: ruleId },
	});

	it.each([
		[
			"every shift that differs, through the first",
			BREAK_COMPARISON,
			{ link: shiftLink, label: "Fix 2 shifts", kind: "fix" },
		],
		[
			"one rule that differs",
			DAILY_HOURS_COMPARISON,
			{
				link: workPolicyRuleLink(WORK_POLICY_RULE.ruleId),
				label: "Fix",
				kind: "fix",
			},
		],
		[
			"several rules of another kind that differ",
			{ ...DAILY_HOURS_COMPARISON, affected: 3 },
			{
				link: workPolicyRuleLink(WORK_POLICY_RULE.ruleId),
				label: "Fix 3 rules",
				kind: "fix",
			},
		],
		[
			"a rule that matches",
			OVERTIME_COMPARISON,
			{
				link: workPolicyRuleLink(OVERTIME_COMPARISON.rules[0]!.ruleId),
				label: "Overtime a month: 72 hours, matches the law. Open the rule.",
				kind: "line",
			},
		],
		[
			"a rule not set",
			LONGEST_RUN_COMPARISON,
			{
				link: { to: "/settings", search: { section: "scheduling" } },
				label:
					"Days without a rest day: not set. Law: At most 12 days. Open Work policy.",
				kind: "line",
			},
		],
	] as const)("fixes or opens %s", (_, comparison, action) => {
		expect(comparisonActionOf(comparison, english)).toEqual(action);
	});

	it("skips a related rule that matches when looking for the one to fix", () => {
		const comparison: AdvisoryComparison = {
			...BREAK_COMPARISON,
			rules: [
				{ ...MORNING_SHIFT_RULE, relation: "MATCHES", ruleId: "other" },
				MORNING_SHIFT_RULE,
			],
		};

		expect(comparisonActionOf(comparison, english)?.link).toEqual(shiftLink);
	});

	it("has no action when the rule to fix no longer exists", () => {
		expect(
			comparisonActionOf(
				{
					...DAILY_HOURS_COMPARISON,
					rules: [{ ...WORK_POLICY_RULE, name: null }],
				},
				english
			)
		).toBeUndefined();
	});
});

describe("decisionWordsOf", () => {
	it.each([
		[LATER_DECISION, "Later, until 16 Jan 2027"],
		[{ ...LATER_DECISION, until: null }, "Later"],
		[
			{ ...LATER_DECISION, decision: "NOT_APPLICABLE", until: null },
			"Not applicable to us",
		],
	] as const)("words %o as %s", (decision, words) => {
		expect(decisionWordsOf(decision, english, "en-GB")).toBe(words);
	});
});

describe("comingUpDateOf", () => {
	it("takes the date to act by, else the regulation's own, else none", () => {
		const upcoming = UPCOMING_ADVISORY;

		expect(comingUpDateOf({ ...upcoming, actBy: "2027-01-01" })).toBe(
			"2027-01-01"
		);
		expect(comingUpDateOf(upcoming)).toBe("2027-07-01");
		expect(comingUpDateOf({ ...upcoming, regulation: null })).toBeNull();
	});
});
