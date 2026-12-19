import type { ScheduleAssignment } from "@/features/scheduling/schedules/api";

/**
 * How many client sites a roster covers, pure: the distinct groups of the
 * post shifts its rows work (a post shift's group is its site's code). It
 * reads the roster's own rows, so anyone who may read the schedule sees it.
 */
export const rosterSiteCount = (
	rows: ReadonlyArray<Pick<ScheduleAssignment, "shift">>
): number =>
	new Set(
		rows.flatMap((row) => (row.shift?.postId != null ? [row.shift.group] : []))
	).size;
