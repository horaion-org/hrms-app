import type { ScheduleShift } from "@/features/scheduling/schedules/api";

/**
 * How many client sites a roster covers, pure: the distinct groups of its
 * shifts that belong to a post (a post shift's group is its site's code).
 */
export const rosterSiteCount = (
	shifts: ReadonlyArray<Pick<ScheduleShift, "group" | "postId">>
): number =>
	new Set(
		shifts.filter((shift) => shift.postId !== null).map((shift) => shift.group)
	).size;
