import { useQuery } from "@tanstack/react-query";
import type { DepartmentPath } from "@/common/companyPath";
import {
	scheduleClearanceQuery,
	type ScheduleClearanceDay,
} from "@/features/scheduling/clearance/api";
import { departmentScope } from "@/features/workspace/scopes";
import { useAccess } from "@/features/workspace/useAccess";

/**
 * A roster's not-cleared days, read as `useRosterPreferenceOutcomes` reads
 * the outcomes: a hand change moves the revision, so they are read again.
 * Undefined while loading, without `schedule:read` at the Department, or on
 * failure; the roster then simply marks no not-cleared day.
 */
export const useScheduleClearance = (
	companyId: string,
	unit: DepartmentPath | undefined,
	scheduleId: string,
	runId: string | null | undefined,
	revision: number
): ReadonlyArray<ScheduleClearanceDay> | undefined => {
	const access = useAccess();
	const allowed =
		unit !== undefined &&
		access.can("schedule:read", departmentScope(unit.departmentId));
	return useQuery(
		scheduleClearanceQuery(
			companyId,
			unit,
			scheduleId,
			runId ?? null,
			revision,
			allowed && runId !== undefined
		)
	).data;
};
