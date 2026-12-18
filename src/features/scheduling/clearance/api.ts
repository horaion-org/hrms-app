import { queryOptions, skipToken } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/common/api-client";
import type { DepartmentPath } from "@/common/companyPath";
import type { QueryOptionsFor } from "@/common/query-client";
import { schedulePath } from "@/features/scheduling/paths";
import { scheduleKey } from "@/features/scheduling/schedules/api";
import { clearanceProblemSchema } from "@/features/skills/api";
import { administrativeMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";

/*
 * Who on a roster is not cleared to work on which of its days, and why (the
 * API's ADR-0162), read once per roster beside its rows under
 * `schedule:read` at its Department.
 */

const scheduleClearanceDaySchema = z.object({
	membershipId: z.string(),
	memberProfileId: z.string(),
	date: z.string(),
	problems: z.array(clearanceProblemSchema),
});

/** One person's day on the roster they are not cleared to work, with why. */
export type ScheduleClearanceDay = z.infer<typeof scheduleClearanceDaySchema>;

const scheduleClearanceSchema = z.object({
	scheduleId: z.string(),
	/** By date, then member; only days someone is not cleared. */
	days: z.array(scheduleClearanceDaySchema),
});

/** Every not-cleared day of one roster. */
export const fetchScheduleClearance = async (
	companyId: string,
	unit: DepartmentPath,
	scheduleId: string,
	signal?: AbortSignal
): Promise<Array<ScheduleClearanceDay>> =>
	(
		await apiRequest(
			`${schedulePath(companyId, unit, scheduleId)}/clearance`,
			scheduleClearanceSchema,
			{ signal }
		)
	).days;

/** The key a roster's clearance is cached under: per run and revision, as its rows are. */
export const scheduleClearanceKey = (
	companyId: string,
	scheduleId: string,
	runId: string | null,
	revision: number
): readonly [
	"scheduling",
	string,
	"schedules",
	string,
	"clearance",
	string | null,
	number,
] =>
	[
		...scheduleKey(companyId, scheduleId),
		"clearance",
		runId,
		revision,
	] as const;

/** A roster's not-cleared days from run `runId` at `revision`; `unit` undefined, or `allowed` false, asks for nothing. */
export const scheduleClearanceQuery = (
	companyId: string,
	unit: DepartmentPath | undefined,
	scheduleId: string,
	runId: string | null,
	revision: number,
	allowed = true
): QueryOptionsFor<
	Array<ScheduleClearanceDay>,
	ReturnType<typeof scheduleClearanceKey>
> =>
	queryOptions({
		queryKey: scheduleClearanceKey(companyId, scheduleId, runId, revision),
		queryFn:
			allowed && unit
				? ({ signal }): Promise<Array<ScheduleClearanceDay>> =>
						fetchScheduleClearance(companyId, unit, scheduleId, signal)
				: skipToken,
		meta: administrativeMeta(companyId),
		staleTime: 30_000,
		retry,
	});
