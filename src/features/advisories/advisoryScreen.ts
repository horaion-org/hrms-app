import type { TFunction } from "i18next";
import {
	ADVISORY_TYPES,
	isOpenRun,
	type Advisories,
	type Advisory,
	type AdvisoryCheckResult,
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
	}).format(
		new Date(value.length === ISO_DATE_LENGTH ? `${value}T12:00:00` : value)
	);
