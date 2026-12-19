import { describe, expect, it } from "vitest";
import { rosterSiteCount } from "@/features/scheduling/roster/rosterSiteCount";
import type { ScheduleAssignment } from "@/features/scheduling/schedules/api";

/** A roster row working a shift of `group`, at a post when `postId` is set. */
const worked = (
	group: string,
	postId: string | null
): Pick<ScheduleAssignment, "shift"> => ({
	shift: {
		shiftId: `copy-${group}`,
		name: "Day",
		group,
		colour: "#1E88E5",
		startTime: "07:00",
		endTime: "19:00",
		unpaidBreakMinutes: 0,
		carriesOvertime: false,
		postId,
	},
});

describe("rosterSiteCount", () => {
	it("counts the distinct sites of the worked post shifts", () => {
		expect(
			rosterSiteCount([
				worked("MBT", "post-mbt-p01"),
				worked("MBT", "post-mbt-p02"),
				worked("CBP", "post-cbp-p01"),
			])
		).toBe(2);
	});

	it("leaves out days off and shifts that belong to no post", () => {
		expect(
			rosterSiteCount([
				worked("MBT", "post-mbt-p01"),
				worked("Front desk", null),
				{ shift: null },
			])
		).toBe(1);
		expect(rosterSiteCount([])).toBe(0);
	});
});
