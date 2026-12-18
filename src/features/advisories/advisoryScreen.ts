import type { TFunction } from "i18next";
import {
	ADVISORY_TYPES,
	isOpenRun,
	NOT_TRACKED,
	type Advisories,
	type Advisory,
	type AdvisoryCheckResult,
	type AdvisoryComparison,
	type AdvisoryDecision,
	type AdvisoryRelatedRule,
	type AdvisoryRun,
	type AdvisoryRunFailure,
} from "@/features/advisories/api";

/** A type the page groups under; an unknown one joins For your awareness. */
export type AdvisoryGroupType = (typeof ADVISORY_TYPES)[number];

/** One group of the list: a type with its advisories. */
export type AdvisoryGroup = {
	type: AdvisoryGroupType;
	advisories: Array<Advisory>;
};

const groupTypeOf = (advisory: Advisory): AdvisoryGroupType =>
	advisory.type === "UNKNOWN" ? "FOR_YOUR_AWARENESS" : advisory.type;

/**
 * The groups shown, in `ADVISORY_TYPES` order, each with its advisories in
 * the API's order (most urgent first); a group with none is left out.
 */
export const advisoryGroupsOf = (
	advisories: ReadonlyArray<Advisory>
): Array<AdvisoryGroup> =>
	ADVISORY_TYPES.map((type) => ({
		type,
		advisories: advisories.filter((advisory) => groupTypeOf(advisory) === type),
	})).filter((group) => group.advisories.length > 0);

/** What the run notice says: a check in progress, or why the latest one failed. */
export type RunNotice =
	{ kind: "running" } | { kind: "failed"; failure: AdvisoryRunFailure };

/** The notice for the latest run of any status; none once it succeeded. */
export const runNoticeOf = (
	latestRun: AdvisoryRun | null
): RunNotice | undefined => {
	if (isOpenRun(latestRun)) return { kind: "running" };
	if (latestRun?.status !== "FAILED") return undefined;
	return { kind: "failed", failure: latestRun.failure ?? "UNKNOWN" };
};

/** Which empty state shows in place of the list. */
export type EmptyState =
	| "noIndustry"
	| "noRegulations"
	| "researching"
	| "noAdvisories"
	| "notCheckedYet";

const WAITING_FOR_REGULATIONS: ReadonlyArray<AdvisoryCheckResult> = [
	"NO_REGULATIONS_TO_COMPARE",
	"RESEARCH_NOT_DONE",
];

/**
 * The empty state, or undefined when there are advisories to list. A
 * succeeded run comes before the industry: a company that was compared had
 * an industry, so an API that does not send `industrySet` yet (read as
 * false) never hides "no advisories". With no regulations yet, research in
 * progress for the profile says so instead.
 */
export const emptyStateOf = (
	advisories: Advisories
): EmptyState | undefined => {
	if (advisories.advisories.length > 0) return undefined;
	if (advisories.run !== null) return "noAdvisories";
	if (!advisories.industrySet) return "noIndustry";
	const checkResult = advisories.latestCheck?.result;
	if (
		(checkResult !== undefined &&
			WAITING_FOR_REGULATIONS.includes(checkResult)) ||
		advisories.latestRun?.failure === "NO_REGULATIONS_TO_COMPARE"
	)
		return advisories.researchInProgress ? "researching" : "noRegulations";
	return "notCheckedYet";
};

/** Where a related rule lives, as its chip names it. */
export type RulePlace =
	"workPolicy" | "constraints" | "shifts" | "employmentTerms";

/**
 * Where a related rule lives: a constraint of the work policy or of a
 * department, a shift, or employment terms. None for a kind or level a newer
 * API adds.
 */
export const rulePlaceOf = (
	rule: AdvisoryRelatedRule
): RulePlace | undefined => {
	if (rule.kind === "EMPLOYMENT_TERMS") return "employmentTerms";
	if (rule.kind === "SHIFT") return "shifts";
	if (rule.kind !== "CONSTRAINT") return undefined;
	if (rule.level === "COMPANY") return "workPolicy";
	return rule.level === "DEPARTMENT" ? "constraints" : undefined;
};

/** The screen that opens a related rule for editing, as a link's props. */
export type RuleLink =
	| { to: "/settings"; search: { section: "employment"; terms: string } }
	| { to: "/settings"; search: { section: "scheduling"; rule: string } }
	| {
			to: "/scheduling";
			search: {
				view: "shifts";
				branch?: string;
				department: string;
				shift: string;
			};
	  }
	| {
			to: "/scheduling";
			search: {
				view: "constraints";
				branch?: string;
				department: string;
				rule: string;
			};
	  };

/**
 * The link that opens a related rule on its own screen. It carries ids
 * only, never an action; the screen opens the rule only when its own list
 * holds it. A shift or a department constraint names its department's
 * Branch too, when known, so Scheduling lists the Branch that holds it. No
 * link once the rule no longer exists (no name), nor when the department a
 * shift or a department constraint needs is missing.
 */
export const ruleLink = (rule: AdvisoryRelatedRule): RuleLink | undefined => {
	if (rule.name === null) return undefined;
	const { ruleId, departmentId } = rule;
	const branch = rule.branchId === null ? {} : { branch: rule.branchId };
	switch (rulePlaceOf(rule)) {
		case "employmentTerms":
			return {
				to: "/settings",
				search: { section: "employment", terms: ruleId },
			};
		case "workPolicy":
			return {
				to: "/settings",
				search: { section: "scheduling", rule: ruleId },
			};
		case "shifts":
			return departmentId === null
				? undefined
				: {
						to: "/scheduling",
						search: {
							view: "shifts",
							...branch,
							department: departmentId,
							shift: ruleId,
						},
					};
		case "constraints":
			return departmentId === null
				? undefined
				: {
						to: "/scheduling",
						search: {
							view: "constraints",
							...branch,
							department: departmentId,
							rule: ruleId,
						},
					};
		case undefined:
			return undefined;
	}
};

/**
 * A related rule's chip label: where it lives, its department when it has
 * one, and its name, e.g. "Constraints · Kitchen · Most hours a day". A rule
 * that no longer exists says so.
 */
export const ruleLabelOf = (
	rule: AdvisoryRelatedRule,
	t: TFunction
): string => {
	if (rule.name === null) return t("advisories.rule.gone");
	const place = rulePlaceOf(rule);
	return [
		place && t(`advisories.rule.places.${place}`),
		rule.departmentName,
		rule.name,
	]
		.filter((part): part is string => Boolean(part))
		.join(" · ");
};

/** The latest daily check, as its line words it. */
export type CheckLine = {
	result: AdvisoryCheckResult;
	/** The day it checked, an ISO date. */
	checkedOn: string;
	/** For a check that found no change: when the run it compared with ended. */
	since: string | undefined;
};

/**
 * The latest check's line, or undefined before the first daily check.
 * "No changes since" names the end of the latest succeeded run, which is
 * what the check compared with; without that run it reads plainly.
 */
export const checkLineOf = (advisories: Advisories): CheckLine | undefined => {
	const check = advisories.latestCheck;
	if (check === null) return undefined;
	if (check.result !== "NO_CHANGE")
		return {
			result: check.result,
			checkedOn: check.checkedOn,
			since: undefined,
		};
	const since = advisories.run?.finishedAt ?? undefined;
	return since === undefined
		? { result: "UNKNOWN", checkedOn: check.checkedOn, since: undefined }
		: { result: "NO_CHANGE", checkedOn: check.checkedOn, since };
};

/** Whole minutes to wait from a 429's Retry-After seconds, rounded up and at least one. */
export const minutesToWait = (
	retryAfterSeconds: number | undefined
): number | undefined =>
	retryAfterSeconds === undefined
		? undefined
		: Math.max(1, Math.ceil(retryAfterSeconds / 60));

const ISO_DATE_LENGTH = "YYYY-MM-DD".length;

/** An ISO date read at midday, so no time zone moves it; an instant as it is. */
const dateOf = (value: string): Date =>
	new Date(value.length === ISO_DATE_LENGTH ? `${value}T12:00:00` : value);

/** The day of the latest daily check, e.g. "17 Dec": always recent, so without the year. */
export const formatCheckDate = (value: string, language: string): string =>
	new Intl.DateTimeFormat(language, { day: "numeric", month: "short" }).format(
		dateOf(value)
	);

/**
 * A day as the page shows it, e.g. "17 Dec 2026", in the person's language.
 * Takes an ISO date (read at midday, so no time zone moves it) or an instant
 * (shown on the person's own calendar).
 */
export const formatAdvisoryDate = (value: string, language: string): string =>
	new Intl.DateTimeFormat(language, {
		day: "numeric",
		month: "short",
		year: "numeric",
	}).format(dateOf(value));

/*
 * The page's sections. Comparisons are checked by code; the model's
 * advisories are split by what can be done about them: a change still to
 * come, something the product does not hold (handled outside Horaion), and
 * everything else, which stays as cards. A decided comparison or card moves
 * to Decided until the decision is undone.
 */

/** What the page shows where, each list in the order it shows it. */
export type AdvisorySections = {
	/** Undecided, in the API's order. */
	comparisons: Array<AdvisoryComparison>;
	/** Changes still to come, soonest first. */
	comingUp: Array<Advisory>;
	/** The model's other findings, undecided, in the API's order. */
	alsoWorthALook: Array<Advisory>;
	/** Findings the product holds no rule for, shown as one folded line. */
	handledOutside: Array<Advisory>;
	decidedComparisons: Array<AdvisoryComparison>;
	decidedAdvisories: Array<Advisory>;
};

/** The three numbers at the top of the page. */
export type StandingCounts = {
	toFix: number;
	comingUp: number;
	matches: number;
};

/** A comparison the page can word: a key or status a newer API adds is left out. */
const isKnown = (comparison: AdvisoryComparison): boolean =>
	comparison.key !== "UNKNOWN" && comparison.status !== "UNKNOWN";

const isDecided = (item: { decision: AdvisoryDecision | null }): boolean =>
	item.decision !== null;

/** A finding the product cannot hold: no rule type for it, and no rule related. */
const isHandledOutside = (advisory: Advisory): boolean =>
	advisory.missingRuleType === NOT_TRACKED &&
	advisory.relatedRules.length === 0;

/** The day a change applies: the date to act by, else the regulation's own date. */
export const comingUpDateOf = (advisory: Advisory): string | null =>
	advisory.actBy ?? advisory.regulation?.effectiveFrom ?? null;

/** Soonest first; a change with no date goes last. ISO dates sort as text. */
const bySoonest = (first: Advisory, second: Advisory): number => {
	const firstDate = comingUpDateOf(first);
	const secondDate = comingUpDateOf(second);
	if (firstDate === secondDate) return 0;
	if (firstDate === null) return 1;
	if (secondDate === null) return -1;
	return firstDate < secondDate ? -1 : 1;
};

/** Splits the comparisons and advisories into the page's sections. */
export const advisorySectionsOf = (
	advisories: Advisories
): AdvisorySections => {
	const comparisons = advisories.comparisons.filter(isKnown);
	const comingUp = advisories.advisories.filter(
		(advisory) => advisory.type === "UPCOMING_CHANGE"
	);
	const handledOutside = advisories.advisories.filter(
		(advisory) =>
			advisory.type !== "UPCOMING_CHANGE" && isHandledOutside(advisory)
	);
	const cards = advisories.advisories.filter(
		(advisory) =>
			advisory.type !== "UPCOMING_CHANGE" && !isHandledOutside(advisory)
	);
	return {
		comparisons: comparisons.filter((comparison) => !isDecided(comparison)),
		comingUp: [...comingUp].sort(bySoonest),
		alsoWorthALook: cards.filter((advisory) => !isDecided(advisory)),
		handledOutside,
		decidedComparisons: comparisons.filter(isDecided),
		decidedAdvisories: cards.filter(isDecided),
	};
};

/**
 * To fix: comparisons that differ and the model's discrepancies, neither
 * decided (a discrepancy handled outside Horaion has nothing to fix here).
 * Coming up: every change still to come. Matches: comparisons that match.
 */
export const standingCountsOf = (
	sections: AdvisorySections
): StandingCounts => ({
	toFix:
		sections.comparisons.filter((comparison) => comparison.status === "DIFFERS")
			.length +
		sections.alsoWorthALook.filter(
			(advisory) => advisory.type === "DISCREPANCY"
		).length,
	comingUp: sections.comingUp.length,
	matches: [...sections.comparisons, ...sections.decidedComparisons].filter(
		(comparison) => comparison.status === "MATCHES"
	).length,
});

const BREAK = "BREAK_DURING_A_SHIFT";

/** A whole number in its unit, e.g. "12 hours" or "1 day"; a unit a newer API adds shows the number alone. */
const figureOf = (
	value: number,
	unit: AdvisoryComparison["unit"],
	t: TFunction
): string =>
	unit === "UNKNOWN"
		? String(value)
		: t(`advisories.comparisons.units.${unit}`, { count: value });

/** The rule compared, named from its key, e.g. "Hours a day". */
export const comparisonNameOf = (
	comparison: AdvisoryComparison,
	t: TFunction
): string =>
	comparison.key === "UNKNOWN"
		? ""
		: t(`advisories.comparisons.keys.${comparison.key}`);

/**
 * The company's figure: "None" without one. The break has no figure (a
 * shift has a break or has none), so it reads "In place" when it matches.
 */
export const comparisonYoursOf = (
	comparison: AdvisoryComparison,
	t: TFunction
): string => {
	if (comparison.key === BREAK && comparison.status === "MATCHES")
		return t("advisories.comparisons.inPlace");
	if (comparison.yours === null) return t("advisories.comparisons.none");
	return figureOf(comparison.yours, comparison.unit, t);
};

/** The law's figure and which way it limits, e.g. "At most 12 hours"; the break's reads "By 6 hours". */
export const comparisonLawOf = (
	comparison: AdvisoryComparison,
	t: TFunction
): string => {
	const figure = figureOf(comparison.law, comparison.unit, t);
	if (comparison.key === BREAK)
		return t("advisories.comparisons.law.BY", { figure });
	if (comparison.bound === "UNKNOWN") return figure;
	return t(`advisories.comparisons.law.${comparison.bound}`, { figure });
};

/**
 * Where a comparison's rules live, from its first rule, as its chip names
 * the place: "Work policy", or "Shifts · Kitchen" when every rule is in the
 * one department. None when no rule is related.
 */
export const comparisonPlaceOf = (
	comparison: AdvisoryComparison,
	t: TFunction
): string | undefined => {
	const [first] = comparison.rules;
	if (first === undefined) return undefined;
	const place = rulePlaceOf(first);
	const oneDepartment = comparison.rules.every(
		(rule) => rule.departmentName === first.departmentName
	);
	const parts = [
		place && t(`advisories.rule.places.${place}`),
		oneDepartment ? first.departmentName : null,
	].filter((part): part is string => Boolean(part));
	return parts.length === 0 ? undefined : parts.join(" · ");
};

/** The work policy, where a rule the company has not set is added. */
const WORK_POLICY_LINK = {
	to: "/settings",
	search: { section: "scheduling" },
} as const;

/**
 * What a comparison's action opens, and its words. `fix` is the button on a
 * rule that differs; `line` makes a compact line (a match, or a rule not
 * set) the link, `label` being its accessible name.
 */
export type ComparisonAction = {
	link: RuleLink | typeof WORK_POLICY_LINK;
	label: string;
	kind: "fix" | "line";
};

/** "Fix", or with more than one rule to fix, "Fix 16 shifts" or "Fix 2 rules". */
const fixLabelOf = (
	comparison: AdvisoryComparison,
	rule: AdvisoryRelatedRule,
	t: TFunction
): string => {
	if (comparison.affected <= 1) return t("advisories.comparisons.fix");
	return rule.kind === "SHIFT"
		? t("advisories.comparisons.fixShifts", { count: comparison.affected })
		: t("advisories.comparisons.fixRules", { count: comparison.affected });
};

/**
 * A comparison's action: when it differs, the first differing rule's link
 * to fix it; when it matches, its first rule's link, named for the whole
 * line ("Overtime a month: 72 hours, matches the law. Open the rule.");
 * when the company has no such rule, the work policy, where one is added,
 * named the same way. None when the rule has no link (it no longer exists,
 * or its department is missing).
 */
export const comparisonActionOf = (
	comparison: AdvisoryComparison,
	t: TFunction
): ComparisonAction | undefined => {
	if (comparison.status === "NOT_SET")
		return {
			link: WORK_POLICY_LINK,
			label: t("advisories.comparisons.openNotSet", {
				name: comparisonNameOf(comparison, t),
				law: comparisonLawOf(comparison, t),
			}),
			kind: "line",
		};
	const rule =
		comparison.status === "DIFFERS"
			? comparison.rules.find((each) => each.relation === "DIFFERS")
			: comparison.rules[0];
	const link = rule && ruleLink(rule);
	if (rule === undefined || link === undefined) return undefined;
	if (comparison.status === "DIFFERS")
		return { link, label: fixLabelOf(comparison, rule, t), kind: "fix" };
	return {
		link,
		label: t("advisories.comparisons.openMatch", {
			name: comparisonNameOf(comparison, t),
			figure: comparisonYoursOf(comparison, t),
		}),
		kind: "line",
	};
};

/** How a decision reads in Decided, e.g. "Later, until 16 Jan 2027". */
export const decisionWordsOf = (
	decision: AdvisoryDecision,
	t: TFunction,
	language: string
): string => {
	if (decision.decision === "LATER" && decision.until !== null)
		return t("advisories.decisions.laterUntil", {
			date: formatAdvisoryDate(decision.until, language),
		});
	return t(`advisories.decisions.kinds.${decision.decision}`);
};
