import { useMemo } from "react";
import type { DepartmentPath } from "@/common/companyPath";
import { useScheduleClearance } from "@/features/scheduling/clearance/useScheduleClearance";
import { hasRosterHours } from "@/features/scheduling/hours/rosterHoursRows";
import {
	useRosterHours,
	type RosterHoursState,
} from "@/features/scheduling/hours/useRosterHours";
import { useRosterPreferenceOutcomes } from "@/features/scheduling/preferenceOutcomes/usePreferenceOutcomes";
import {
	notClearedFindings,
	type Finding,
} from "@/features/scheduling/roster/findings/finding";
import { rosterSiteCount } from "@/features/scheduling/roster/rosterSiteCount";
import type { Schedule } from "@/features/scheduling/schedules/api";
import {
	useScheduleConstraints,
	type ConstraintList,
} from "@/features/scheduling/schedules/useScheduleConstraints";
import {
	useScheduleShifts,
	type ShiftList,
} from "@/features/scheduling/schedules/useScheduleShifts";
import type { PreferenceOutcomeLookup } from "@/features/shiftPreferences/preferenceOutcome";

/** What the roster page reads beside a schedule's rows. */
export type RosterReads = {
	/** The roster's hours by person, while the hours ledger holds its days. */
	rosterHours: RosterHoursState;
	/** What the roster made of each person's shift preferences, said in a chosen day's panel. */
	preferenceOutcomes: PreferenceOutcomeLookup | undefined;
	/** The frozen shifts, which only name what the findings refer to. */
	shifts: ShiftList;
	/** The frozen constraints, which only name what the findings refer to. */
	constraints: ConstraintList;
	/** The days members are not cleared to work, as findings; none until read, or when they can't be. */
	notCleared: ReadonlyArray<Finding>;
	/** How many sites the frozen shifts' posts are at; 0 until the shifts are read. */
	siteCount: number;
};

/**
 * The reads beside a schedule's roster, per run and revision as its rows
 * are: `schedule` undefined until it is read, `runId` undefined until it has
 * a roster.
 */
export const useRosterReads = (
	companyId: string,
	unit: DepartmentPath | undefined,
	scheduleId: string,
	runId: string | null | undefined,
	schedule: Schedule | undefined
): RosterReads => {
	const revision = schedule?.rosterRevision ?? 0;
	const rosterHours = useRosterHours(
		companyId,
		unit,
		scheduleId,
		runId,
		revision,
		schedule !== undefined && hasRosterHours(schedule)
	);
	const preferenceOutcomes = useRosterPreferenceOutcomes(
		companyId,
		unit,
		scheduleId,
		runId,
		revision
	);
	const rosterSchedule = runId !== undefined ? schedule : undefined;
	const shifts = useScheduleShifts(
		companyId,
		rosterSchedule,
		rosterSchedule?.scheduleId
	);
	const constraints = useScheduleConstraints(companyId, rosterSchedule);
	const clearanceDays = useScheduleClearance(
		companyId,
		unit,
		scheduleId,
		runId,
		revision
	);
	const notCleared = useMemo(
		() => notClearedFindings(clearanceDays ?? []),
		[clearanceDays]
	);
	const siteCount = rosterSiteCount(
		shifts.status === "ready" ? shifts.items : []
	);
	return {
		rosterHours,
		preferenceOutcomes,
		shifts,
		constraints,
		notCleared,
		siteCount,
	};
};
