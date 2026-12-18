import type { ScheduleClearanceDay } from "@/features/scheduling/clearance/api";

/** Aisha (m-1) not cleared on Tuesday 13 October 2026: her licence has expired. */
export const scheduleClearanceDayFixture = (
	overrides: Partial<ScheduleClearanceDay> = {}
): ScheduleClearanceDay => ({
	membershipId: "m-1",
	memberProfileId: "mp-1",
	date: "2026-10-13",
	problems: [
		{
			kind: "REQUIRED_SKILL_EXPIRED",
			skillId: "skill-licence",
			skillName: "Security Officer Licence",
			jobTitleGradeCode: null,
			heldGradeCode: null,
		},
	],
	...overrides,
});
