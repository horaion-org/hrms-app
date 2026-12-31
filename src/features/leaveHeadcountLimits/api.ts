import { queryOptions, skipToken } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest, apiRequestVoid } from "@/common/api-client";
import { companyPath } from "@/common/companyPath";
import type { QueryOptionsFor } from "@/common/query-client";
import {
	leaveHeadcountLimitActionSchema,
	type LEAVE_HEADCOUNT_LIMIT_ACTIONS,
} from "@/features/leave/leaveHeadcountLimit";
import { administrativeMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";
import {
	reachedBranchSchema,
	reachedDepartmentSchema,
} from "@/features/workspace/unitReach";

/*
 * The company's leave headcount limits as HR and department admins manage
 * them: how many people may be on leave on the same day. Read under
 * `leave_headcount_limit:read` and changed under
 * `leave_headcount_limit:update`, both held anywhere: the API lists the
 * whole company's limits and those of the reader's units, and marks each row
 * with `canEdit` when the caller's update key covers everything it applies to.
 */

/** The most people a limit can allow on leave on one day. */
export const MAX_PEOPLE_ON_LEAVE = 999;

const jobTitleOptionSchema = z.object({
	jobTitleId: z.string(),
	jobTitleName: z.string(),
	departmentId: z.string(),
	departmentName: z.string(),
});

/** A job title the caller may set a limit for, with its Department. */
export type JobTitleOption = z.infer<typeof jobTitleOptionSchema>;

const leaveTypeChoiceSchema = z.object({
	leaveTypeId: z.string(),
	code: z.string(),
	name: z.string(),
});

/** A leave type a limit can count. */
export type LeaveTypeChoice = z.infer<typeof leaveTypeChoiceSchema>;

const leaveHeadcountLimitSchema = z.object({
	leaveHeadcountLimitId: z.string(),
	maxPeopleOnLeave: z.number().int().nonnegative(),
	/** Who it applies to: at most one of the three has rows; all empty is the whole company. */
	appliesToBranches: z.array(reachedBranchSchema),
	appliesToDepartments: z.array(reachedDepartmentSchema),
	appliesToJobTitles: z.array(jobTitleOptionSchema),
	/** Both null is always; the end is included. */
	periodStartDate: z.iso.date().nullable(),
	periodEndDate: z.iso.date().nullable(),
	repeatsEveryYear: z.boolean(),
	/** The leave that counts; may hold a type switched off since. */
	countedLeaveTypes: z.array(leaveTypeChoiceSchema),
	actionWhenLimitReached: leaveHeadcountLimitActionSchema,
	/** Whether the caller may change it; when in doubt, no. */
	canEdit: z.boolean().catch(false),
});

/** One leave headcount limit as its admins see it. */
export type LeaveHeadcountLimit = z.infer<typeof leaveHeadcountLimitSchema>;

const leaveHeadcountLimitsSchema = z.object({
	limits: z.array(leaveHeadcountLimitSchema),
	/** The active leave types a limit can count. */
	leaveTypeOptions: z.array(leaveTypeChoiceSchema),
	/** The active job titles the caller may set a limit for; none when they cannot change limits. */
	jobTitleOptions: z.array(jobTitleOptionSchema).catch([]),
});

/** The limits the caller sees, and what a dialog may offer to choose from. */
export type LeaveHeadcountLimits = z.infer<typeof leaveHeadcountLimitsSchema>;

/** What adding or replacing a limit sends. The three id lists empty is the whole company. */
export type LeaveHeadcountLimitBody = {
	maxPeopleOnLeave: number;
	appliesToBranchIds: Array<string>;
	appliesToDepartmentIds: Array<string>;
	appliesToJobTitleIds: Array<string>;
	periodStartDate: string | null;
	periodEndDate: string | null;
	repeatsEveryYear: boolean;
	countedLeaveTypeIds: Array<string>;
	actionWhenLimitReached: (typeof LEAVE_HEADCOUNT_LIMIT_ACTIONS)[number];
};

const leaveHeadcountLimitsPath = (companyId: string): string =>
	`${companyPath(companyId)}/leave-headcount-limits`;

const leaveHeadcountLimitPath = (
	companyId: string,
	leaveHeadcountLimitId: string
): string =>
	`${leaveHeadcountLimitsPath(companyId)}/${encodeURIComponent(leaveHeadcountLimitId)}`;

/** The limits the caller sees, oldest first. */
export const fetchLeaveHeadcountLimits = (
	companyId: string,
	signal?: AbortSignal
): Promise<LeaveHeadcountLimits> =>
	apiRequest(leaveHeadcountLimitsPath(companyId), leaveHeadcountLimitsSchema, {
		signal,
	});

/** Adds a limit; requests already made stay as they are. */
export const createLeaveHeadcountLimit = (
	companyId: string,
	body: LeaveHeadcountLimitBody
): Promise<LeaveHeadcountLimit> =>
	apiRequest(leaveHeadcountLimitsPath(companyId), leaveHeadcountLimitSchema, {
		method: "POST",
		body,
	});

/** Replaces every field of a limit. */
export const updateLeaveHeadcountLimit = (
	companyId: string,
	leaveHeadcountLimitId: string,
	body: LeaveHeadcountLimitBody
): Promise<LeaveHeadcountLimit> =>
	apiRequest(
		leaveHeadcountLimitPath(companyId, leaveHeadcountLimitId),
		leaveHeadcountLimitSchema,
		{ method: "PUT", body }
	);

/** Removes a limit; leave already approved stays. */
export const deleteLeaveHeadcountLimit = (
	companyId: string,
	leaveHeadcountLimitId: string
): Promise<void> =>
	apiRequestVoid(leaveHeadcountLimitPath(companyId, leaveHeadcountLimitId), {
		method: "DELETE",
	});

/** Every leave headcount limit query of a company starts with this. */
export const leaveHeadcountLimitsKey = (
	companyId: string
): readonly ["leave-headcount-limits", string] =>
	["leave-headcount-limits", companyId] as const;

/** The limits the caller sees; `allowed` false asks for nothing. */
export const leaveHeadcountLimitsQuery = (
	companyId: string,
	allowed = true
): QueryOptionsFor<
	LeaveHeadcountLimits,
	readonly ["leave-headcount-limits", string, "list"]
> =>
	queryOptions({
		queryKey: [...leaveHeadcountLimitsKey(companyId), "list"] as const,
		queryFn: allowed
			? ({ signal }): Promise<LeaveHeadcountLimits> =>
					fetchLeaveHeadcountLimits(companyId, signal)
			: skipToken,
		meta: administrativeMeta(companyId),
		staleTime: 30_000,
		retry,
	});
