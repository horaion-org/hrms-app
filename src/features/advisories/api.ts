import { queryOptions, skipToken } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/common/api-client";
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

/** The advisory types, in the order the page groups them. */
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
});

export type Advisories = z.infer<typeof advisoriesSchema>;
export type Advisory = z.infer<typeof advisorySchema>;
export type AdvisoryRegulation = z.infer<typeof regulationSchema>;
export type AdvisoryRelatedRule = z.infer<typeof relatedRuleSchema>;
export type AdvisoryRun = z.infer<typeof advisoryRunSchema>;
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

/** Starts a check of the company's rules against its regulations; the API answers 202 with the pending run. */
export const startAdvisoryRun = (companyId: string): Promise<AdvisoryRun> =>
	apiRequest(`${advisoriesPath(companyId)}/runs`, advisoryRunSchema, {
		method: "POST",
	});
