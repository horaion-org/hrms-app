import { queryOptions, skipToken } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest, apiRequestVoid } from "@/common/api-client";
import { companyPath } from "@/common/companyPath";
import type { QueryOptionsFor } from "@/common/query-client";
import { administrativeMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";

/*
 * A company's regulation advisories (hrms-backend-v2 ADR-0158): what the
 * latest succeeded compare run found, the latest daily check, and the
 * latest run of any status. Every code is a closed list in the API; a value
 * a newer API adds reads as UNKNOWN instead of failing the page. The model's
 * text is plain text and is never rendered as HTML.
 */

/** The company's advisories: `/api/v1/companies/{companyId}/advisories`. */
const advisoriesPath = (companyId: string): string =>
	`${companyPath(companyId)}/advisories`;

export const ADVISORY_RUN_STATUSES = [
	"PENDING",
	"RUNNING",
	"SUCCEEDED",
	"FAILED",
] as const;

export const ADVISORY_RUN_FAILURES = [
	"MODEL_UNAVAILABLE",
	"ANSWER_REJECTED",
	"TIMED_OUT",
	"PROCESSING_FAILED",
	"NO_REGULATIONS_TO_COMPARE",
	"TOO_MANY_RULES",
] as const;

export const ADVISORY_CHECK_RESULTS = [
	"NO_CHANGE",
	"RUN_STARTED",
	"RUN_ALREADY_OPEN",
	"TOO_MANY_RULES",
	"NO_REGULATIONS_TO_COMPARE",
	"RESEARCH_NOT_DONE",
] as const;

/** The advisory types. */
export const ADVISORY_TYPES = [
	"DISCREPANCY",
	"UPCOMING_CHANGE",
	"FOR_YOUR_AWARENESS",
] as const;

export const ADVISORY_PRIORITIES = ["HIGH", "MEDIUM", "LOW"] as const;

/** Where a company rule an advisory relates to lives. */
export const ADVISORY_RULE_KINDS = [
	"CONSTRAINT",
	"SHIFT",
	"EMPLOYMENT_TERMS",
] as const;

/** How a company rule stands against the regulation. */
export const ADVISORY_RULE_RELATIONS = [
	"DIFFERS",
	"MATCHES",
	"RELATED",
] as const;

/** A constraint's level: the work policy's (`COMPANY`) or a department's own. */
export const ADVISORY_RULE_LEVELS = ["COMPANY", "DEPARTMENT"] as const;

/** `missingRuleType` when the product has no rule type for the finding. */
export const NOT_TRACKED = "NOT_TRACKED";

/**
 * The rules compared with the law by code, not by the model, in the order
 * the API sends them (hrms-backend-v2 `AdvisoryComparisons`).
 */
export const COMPARISON_KEYS = [
	"BREAK_DURING_A_SHIFT",
	"MOST_WORK_HOURS_A_DAY",
	"MOST_OVERTIME_HOURS_A_MONTH",
	"REST_DAYS_A_WEEK",
	"LONGEST_RUN_WITHOUT_A_REST_DAY",
] as const;

/** How the company's rule stands against the law; `NOT_SET` when it has no rule of that kind. */
export const COMPARISON_STATUSES = ["MATCHES", "DIFFERS", "NOT_SET"] as const;

export const COMPARISON_UNITS = ["HOURS", "DAYS"] as const;

/** Which way the law limits a figure. */
export const COMPARISON_BOUNDS = ["AT_MOST", "AT_LEAST"] as const;

/** What a person decided about something to fix; `LATER` lasts 30 days. */
export const ADVISORY_DECISIONS = ["NOT_APPLICABLE", "LATER"] as const;

/** How binding a regulation's source is; the last two are guidance, never law. */
export const REGULATION_LEGAL_WEIGHTS = [
	"LAW",
	"REGULATION",
	"OFFICIAL_GUIDELINE",
	"INDUSTRY_AGREEMENT",
] as const;

/** Where a regulation stands. */
export const REGULATION_STATUSES = [
	"IN_FORCE",
	"ANNOUNCED",
	"PROPOSED",
	"WITHDRAWN",
] as const;

/** One compare run; only what the page shows is read. */
const advisoryRunSchema = z.object({
	runId: z.string(),
	status: z.enum([...ADVISORY_RUN_STATUSES, "UNKNOWN"]).catch("UNKNOWN"),
	/** Why it failed; set only when it FAILED. */
	failure: z
		.enum([...ADVISORY_RUN_FAILURES, "UNKNOWN"])
		.nullable()
		.catch("UNKNOWN"),
	requestedAt: z.iso.datetime({ offset: true }),
	finishedAt: z.iso.datetime({ offset: true }).nullable(),
	/** How many company rules it compared; null on an old run, or from an API that does not send it yet. */
	rulesCompared: z.number().int().nonnegative().nullable().catch(null),
	/** With how many regulation items; null as above. */
	regulationItemsCompared: z
		.number()
		.int()
		.nonnegative()
		.nullable()
		.catch(null),
});

/** The regulation item an advisory rests on, as the page shows its source. */
const regulationSchema = z.object({
	title: z.string(),
	sourcePublisher: z.string(),
	/** The only link the page shows, so only an https link is kept; anything else reads as no link. */
	sourceUrl: z
		.url({ protocol: /^https$/ })
		.nullable()
		.catch(null),
	/** The sentence quoted word for word from the source. */
	quote: z
		.string()
		.nullish()
		.transform((value) => value ?? null),
	/** The day it applies from; null when not stated, or from an API that does not send it yet. */
	effectiveFrom: z.iso.date().nullable().catch(null),
	legalWeight: z
		.enum([...REGULATION_LEGAL_WEIGHTS, "UNKNOWN"])
		.catch("UNKNOWN"),
	status: z.enum([...REGULATION_STATUSES, "UNKNOWN"]).catch("UNKNOWN"),
});

/**
 * A company rule an advisory relates to. Its name, level and department are
 * added by the API after the model answered; the ids are used only to link
 * to the rule's own screen.
 */
const relatedRuleSchema = z.object({
	kind: z.enum([...ADVISORY_RULE_KINDS, "UNKNOWN"]).catch("UNKNOWN"),
	ruleId: z.string(),
	relation: z.enum([...ADVISORY_RULE_RELATIONS, "UNKNOWN"]).catch("UNKNOWN"),
	/** Null when the rule no longer exists. */
	name: z.string().nullable().catch(null),
	/** Set for a constraint only. */
	level: z.enum(ADVISORY_RULE_LEVELS).nullable().catch(null),
	/** The department of a department constraint or of a shift. */
	departmentId: z.string().nullable().catch(null),
	departmentName: z.string().nullable().catch(null),
	/** That department's Branch; null without a department, or from an API that does not send it yet. */
	branchId: z.string().nullable().catch(null),
	/** How long a shift lasts; null for any other rule, or from an API that does not send it yet. */
	lengthMinutes: z.number().int().positive().nullable().catch(null),
});

/**
 * A person's live decision on something to fix. The API leaves out a
 * `LATER` that has expired, so any decision read here is live.
 */
const decisionSchema = z.object({
	decisionId: z.string(),
	decision: z.enum([...ADVISORY_DECISIONS, "UNKNOWN"]).catch("UNKNOWN"),
	decidedAt: z.iso.datetime({ offset: true }),
	/** The last day a `LATER` lasts; null for `NOT_APPLICABLE`. */
	until: z.iso.date().nullable().catch(null),
});

/**
 * One company rule compared with the law by code. `yours` and `law` are
 * whole numbers in `unit`; `yours` is null when the company has no such
 * rule, and always for the break (a shift has one or has none).
 * `subjectKey` is opaque: it is only sent back to record a decision.
 */
const comparisonSchema = z.object({
	key: z.enum([...COMPARISON_KEYS, "UNKNOWN"]).catch("UNKNOWN"),
	status: z.enum([...COMPARISON_STATUSES, "UNKNOWN"]).catch("UNKNOWN"),
	yours: z.number().int().nullable().catch(null),
	law: z.number().int(),
	unit: z.enum([...COMPARISON_UNITS, "UNKNOWN"]).catch("UNKNOWN"),
	bound: z.enum([...COMPARISON_BOUNDS, "UNKNOWN"]).catch("UNKNOWN"),
	/** How many rules differ (for the break, how many shifts); 0 on a match. */
	affected: z.number().int().nonnegative().catch(0),
	/** The law's public page; https only, as a regulation's source. */
	sourceUrl: z
		.url({ protocol: /^https$/ })
		.nullable()
		.catch(null),
	/** A short citation of that page, such as "Employment Act s 38(5)"; null when there is none. */
	sourceLabel: z.string().nullable().catch(null),
	subjectKey: z.string(),
	decision: decisionSchema.nullable().catch(null),
	/** The related rules, at most 50; for a `DIFFERS` only those that differ. */
	rules: z.array(relatedRuleSchema).catch([]),
});

/**
 * One advisory. An API that does not send the newer fields yet reads as no
 * headline, no figures, no missing rule type and no related rules; such an
 * advisory still has its `message`, which a newer one leaves null.
 */
const advisorySchema = z.object({
	advisoryId: z.string(),
	type: z.enum([...ADVISORY_TYPES, "UNKNOWN"]).catch("UNKNOWN"),
	priority: z.enum([...ADVISORY_PRIORITIES, "UNKNOWN"]).catch("UNKNOWN"),
	headline: z.string().nullable().catch(null),
	/** The company's figure with its unit. */
	yours: z.string().nullable().catch(null),
	/** The regulation's figure with its unit. */
	law: z.string().nullable().catch(null),
	message: z.string().nullable().catch(null),
	suggestedAction: z.string().nullable(),
	/** `NOT_TRACKED`, or the constraint type that could hold a rule for this; null when a rule is related. */
	missingRuleType: z.string().nullable().catch(null),
	relatedRules: z.array(relatedRuleSchema).catch([]),
	actBy: z.iso.date().nullable(),
	newSincePreviousRun: z.boolean(),
	/** Null when the regulation item no longer exists, or from an API that does not send it yet. */
	regulation: regulationSchema.nullable().catch(null),
	/** Sent back to record a decision; null from an API that does not send it yet, which offers none. */
	subjectKey: z.string().nullable().catch(null),
	decision: decisionSchema.nullable().catch(null),
});

/**
 * `run` is the latest succeeded run, whose advisories these are; `latestRun`
 * the latest run of any status, to follow one in progress or explain a
 * failed one. `latestCheck.message` is the API's English sentence, so it is
 * not read: the page words the check itself. An API that does not send
 * `latestRun`, `industrySet` or `researchInProgress` yet reads as null and
 * false.
 */
const advisoriesSchema = z.object({
	run: advisoryRunSchema.nullable(),
	overallNote: z.string().nullable(),
	advisories: z.array(advisorySchema),
	latestCheck: z
		.object({
			checkedOn: z.iso.date(),
			result: z.enum([...ADVISORY_CHECK_RESULTS, "UNKNOWN"]).catch("UNKNOWN"),
		})
		.nullable(),
	latestRun: advisoryRunSchema.nullable().catch(null),
	/** Whether the company has chosen its industry, without which nothing is compared. */
	industrySet: z.boolean().catch(false),
	/** Whether research for the company's current profile is waiting or running. */
	researchInProgress: z.boolean().catch(false),
	/** Computed now from the company's current rules; empty when its country has no figures, or from an older API. */
	comparisons: z.array(comparisonSchema).catch([]),
	/** When the daily check starts, "HH:mm" on `dailyCheckZone`'s clock; null when checks are off, or from an older API. */
	dailyCheckFrom: z
		.string()
		.regex(/^([01]\d|2[0-3]):[0-5]\d$/)
		.nullable()
		.catch(null),
	/** The IANA zone `dailyCheckFrom` is read in, e.g. "Asia/Singapore". */
	dailyCheckZone: z.string().nullable().catch(null),
});

export type Advisories = z.infer<typeof advisoriesSchema>;
export type Advisory = z.infer<typeof advisorySchema>;
export type AdvisoryRegulation = z.infer<typeof regulationSchema>;
export type AdvisoryRelatedRule = z.infer<typeof relatedRuleSchema>;
export type AdvisoryRun = z.infer<typeof advisoryRunSchema>;
export type AdvisoryComparison = z.infer<typeof comparisonSchema>;
export type AdvisoryDecision = z.infer<typeof decisionSchema>;
export type AdvisoryDecisionKind = (typeof ADVISORY_DECISIONS)[number];
export type AdvisoryType = Advisory["type"];
export type AdvisoryRunFailure = NonNullable<AdvisoryRun["failure"]>;
export type AdvisoryCheckResult = NonNullable<
	Advisories["latestCheck"]
>["result"];

/** Whether a run is still to end: saved, or being worked on. */
export const isOpenRun = (run: AdvisoryRun | null | undefined): boolean =>
	run?.status === "PENDING" || run?.status === "RUNNING";

/** Reads the company's current advisories. */
export const fetchAdvisories = (
	companyId: string,
	signal?: AbortSignal
): Promise<Advisories> =>
	apiRequest(advisoriesPath(companyId), advisoriesSchema, { signal });

/** The key the advisories are cached under; a run's own key starts with it. */
export const advisoriesKey = (
	companyId: string
): readonly ["advisories", string] => ["advisories", companyId] as const;

/**
 * The company's advisories; `allowed` false (no `advisory:read`) asks for
 * nothing. Read again every thirty seconds while research for the profile is
 * in progress and the tab is visible, so the page moves on once it ends.
 */
export const advisoriesQuery = (
	companyId: string,
	allowed = true
): QueryOptionsFor<Advisories, ReturnType<typeof advisoriesKey>> =>
	queryOptions({
		queryKey: advisoriesKey(companyId),
		queryFn: allowed
			? ({ signal }): Promise<Advisories> => fetchAdvisories(companyId, signal)
			: skipToken,
		refetchInterval: (query) =>
			query.state.data?.researchInProgress === true ? 30_000 : false,
		refetchIntervalInBackground: false,
		meta: administrativeMeta(companyId),
		staleTime: 30_000,
		retry,
	});

/** One run, read again every ten seconds while it is open and the tab is visible. */
export const advisoryRunQuery = (
	companyId: string,
	runId: string,
	enabled: boolean
): QueryOptionsFor<
	AdvisoryRun,
	readonly ["advisories", string, "runs", string]
> =>
	queryOptions({
		queryKey: ["advisories", companyId, "runs", runId] as const,
		queryFn: ({ signal }) =>
			apiRequest(
				`${advisoriesPath(companyId)}/runs/${encodeURIComponent(runId)}`,
				advisoryRunSchema,
				{ signal }
			),
		enabled,
		refetchInterval: (query) => (isOpenRun(query.state.data) ? 10_000 : false),
		refetchIntervalInBackground: false,
		meta: administrativeMeta(companyId),
		retry,
	});

/** Records a decision on a comparison or an advisory, replacing any on the same subject. */
export const setAdvisoryDecision = (
	companyId: string,
	subjectKey: string,
	decision: AdvisoryDecisionKind
): Promise<AdvisoryDecision> =>
	apiRequest(`${advisoriesPath(companyId)}/decisions`, decisionSchema, {
		method: "PUT",
		body: { subjectKey, decision },
	});

/** Undoes a decision; the API answers 204. */
export const clearAdvisoryDecision = (
	companyId: string,
	decisionId: string
): Promise<void> =>
	apiRequestVoid(
		`${advisoriesPath(companyId)}/decisions/${encodeURIComponent(decisionId)}`,
		{ method: "DELETE" }
	);
