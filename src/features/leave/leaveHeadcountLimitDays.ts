import { queryOptions, skipToken } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/common/api-client";
import { companyPath } from "@/common/companyPath";
import type { QueryOptionsFor } from "@/common/query-client";
import {
	leaveHeadcountLimitActionSchema,
	limitAppliesToSchema,
} from "@/features/leave/leaveHeadcountLimit";
import { administrativeMeta, selfMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";

/*
 * The days a leave headcount limit has something to say about: for the apply
 * form, the days already full; for an approver, each day of a pending
 * request against its limit. Counts and names of units or job titles only,
 * never who is away.
 */

/** A day a limit covers, and how many others already have approved leave on it. */
const limitedDaySchema = z.object({
	date: z.iso.date(),
	/** Others with approved leave; the person themselves is not counted. */
	peopleOnLeave: z.number().int().nonnegative(),
	maxPeopleOnLeave: z.number().int().nonnegative(),
	appliesTo: limitAppliesToSchema,
});

/** The full days a refused application names. */
export const fullDaysSchema = z.array(limitedDaySchema);

/** One full day: who the limit is for, and how many are away of the most allowed. */
export type FullDay = z.infer<typeof limitedDaySchema>;

const dayOverHeadcountLimitSchema = limitedDaySchema.extend({
	action: leaveHeadcountLimitActionSchema,
});

/** A full day before applying, and whether applying for it is refused or only warned about. */
export type DayOverHeadcountLimit = z.infer<typeof dayOverHeadcountLimitSchema>;

const daysOverHeadcountLimitsSchema = z.object({
	days: z.array(dayOverHeadcountLimitSchema),
});

const requestHeadcountLimitDaySchema = dayOverHeadcountLimitSchema.extend({
	/** Whether approving takes the day over its limit; any such day needs a comment. */
	over: z.boolean(),
});

/** One day of a pending request against the limit that covers it. */
export type RequestHeadcountLimitDay = z.infer<
	typeof requestHeadcountLimitDaySchema
>;

/** One's own leave without `memberId`, else that member's. */
const leaveRequestsPath = (companyId: string, memberId?: string): string =>
	memberId
		? `${companyPath(companyId)}/member-profiles/${encodeURIComponent(memberId)}/leave-requests`
		: `${companyPath(companyId)}/me/leave-requests`;

/** The leave type, by code, and the days asked about; at most 366 days, the end included. */
export type HeadcountLimitPeriod = {
	leaveType: string;
	startDate: string;
	endDate: string;
};

/** Every "days over a limit" query of a company starts with this. */
export const daysOverHeadcountLimitsKey = (
	companyId: string
): readonly ["leave", string, "days-over-headcount-limits"] =>
	["leave", companyId, "days-over-headcount-limits"] as const;

/**
 * The full days of a period for one leave type: the caller's own without
 * `memberId`. `allowed` false asks for nothing.
 */
export const daysOverHeadcountLimitsQuery = (
	companyId: string,
	{ leaveType, startDate, endDate }: HeadcountLimitPeriod,
	memberId?: string,
	allowed = true
): QueryOptionsFor<
	Array<DayOverHeadcountLimit>,
	readonly [
		"leave",
		string,
		"days-over-headcount-limits",
		string,
		string,
		string,
		string,
	]
> =>
	queryOptions({
		queryKey: [
			...daysOverHeadcountLimitsKey(companyId),
			memberId ?? "me",
			leaveType,
			startDate,
			endDate,
		] as const,
		queryFn: allowed
			? async ({ signal }): Promise<Array<DayOverHeadcountLimit>> => {
					const search = new URLSearchParams({ leaveType, startDate, endDate });
					const { days } = await apiRequest(
						`${leaveRequestsPath(companyId, memberId)}/days-over-headcount-limits?${search}`,
						daysOverHeadcountLimitsSchema,
						{ signal }
					);
					return days;
				}
			: skipToken,
		meta: memberId
			? administrativeMeta(companyId, { record: true })
			: selfMeta(companyId),
		staleTime: 30_000,
		retry,
	});

/** Every "a request's days against its limits" query of a company starts with this. */
export const requestHeadcountLimitDaysKey = (
	companyId: string
): readonly ["leave", string, "request-headcount-limit-days"] =>
	["leave", companyId, "request-headcount-limit-days"] as const;

/**
 * The days of a pending request that a limit covers, for whoever decides it;
 * none when no limit does. `allowed` false asks for nothing.
 */
export const requestHeadcountLimitDaysQuery = (
	companyId: string,
	membershipId: string,
	leaveRequestId: string,
	allowed = true
): QueryOptionsFor<
	Array<RequestHeadcountLimitDay>,
	readonly ["leave", string, "request-headcount-limit-days", string, string]
> =>
	queryOptions({
		queryKey: [
			...requestHeadcountLimitDaysKey(companyId),
			membershipId,
			leaveRequestId,
		] as const,
		queryFn: allowed
			? ({ signal }): Promise<Array<RequestHeadcountLimitDay>> =>
					apiRequest(
						`${leaveRequestsPath(companyId, membershipId)}/${encodeURIComponent(leaveRequestId)}/headcount-limit-days`,
						z.array(requestHeadcountLimitDaySchema),
						{ signal }
					)
			: skipToken,
		meta: administrativeMeta(companyId, { record: true }),
		staleTime: 30_000,
		retry,
	});
