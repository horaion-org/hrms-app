import { describe, expect, it } from "vitest";
import { postFixture, siteFixture } from "@/features/sites/fixtures";
import {
	PRESETS,
	postShiftBodies,
	postShiftColour,
} from "@/features/sites/shiftPresets";
import { SHIFT_COLOURS } from "@/features/scheduling/shifts/shiftColours";

describe("post shift presets", () => {
	it("makes one body per slot, in order, named after the post and grouped by the site", () => {
		const bodies = postShiftBodies(
			postFixture(),
			siteFixture(),
			PRESETS.dayNight12,
			["jt-officer"]
		);
		expect(bodies).toEqual([
			{
				name: "MBT-P01 Day",
				group: "MBT",
				colour: postShiftColour("Static"),
				startTime: "07:00",
				endTime: "19:00",
				days: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
				jobTitleIds: ["jt-officer"],
				unpaidBreakMinutes: 0,
				carriesOvertime: false,
				postId: "post-mbt-p01",
			},
			expect.objectContaining({
				name: "MBT-P01 Night",
				startTime: "19:00",
				endTime: "07:00",
			}),
		]);
	});

	it("offers three 8-hour shifts, one day shift from Monday to Saturday, and one custom slot", () => {
		expect(PRESETS.threeEight.map((slot) => [slot.start, slot.end])).toEqual([
			["07:00", "15:00"],
			["15:00", "23:00"],
			["23:00", "07:00"],
		]);
		expect(PRESETS.dayOnly).toEqual([
			{
				label: "Day",
				start: "08:00",
				end: "20:00",
				days: ["MON", "TUE", "WED", "THU", "FRI", "SAT"],
			},
		]);
		expect(PRESETS.custom).toHaveLength(1);
	});

	it("colours a post's shifts by its type, whatever the case, and any other type with the first colour", () => {
		expect(postShiftColour(" patrol ")).toBe(postShiftColour("Patrol"));
		expect(postShiftColour("Control room")).not.toBe(postShiftColour("Static"));
		expect(postShiftColour("Concierge")).toBe(SHIFT_COLOURS[0].value);
	});
});
