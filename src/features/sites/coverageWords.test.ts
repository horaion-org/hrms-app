import { describe, expect, it } from "vitest";
import {
	coverageByPostOf,
	openShiftsTotal,
	postStaffing,
	rosteredHours,
} from "@/features/sites/coverageWords";
import {
	postCoverageFixture,
	siteCoverageFixture,
} from "@/features/sites/fixtures";
import { comingWeek } from "@/features/sites/useSiteCoverage";

describe("postStaffing", () => {
	it("reads a post with nothing open as staffed", () => {
		expect(postStaffing(postCoverageFixture())).toEqual({ kind: "staffed" });
	});

	it("counts the open shifts of a rostered post", () => {
		expect(postStaffing(postCoverageFixture({ open: 2 }))).toEqual({
			kind: "open",
			count: 2,
		});
	});

	it("reads open shifts on days without a roster as not rostered", () => {
		expect(
			postStaffing(postCoverageFixture({ open: 14, daysWithoutRoster: 7 }))
		).toEqual({ kind: "notRostered", days: 7 });
	});

	it("reads days without a roster but nothing open as staffed", () => {
		expect(
			postStaffing(postCoverageFixture({ open: 0, daysWithoutRoster: 2 }))
		).toEqual({ kind: "staffed" });
	});
});

describe("coverage totals", () => {
	it("keys every site's posts by post id", () => {
		expect(Object.keys(coverageByPostOf(siteCoverageFixture())).sort()).toEqual(
			["post-cbp-p01", "post-cbp-p02", "post-mbt-p01", "post-mbt-p02"]
		);
		expect(coverageByPostOf(undefined)).toEqual({});
	});

	it("sums the open shifts of every site, and none before the read", () => {
		expect(openShiftsTotal(siteCoverageFixture())).toBe(16);
		expect(openShiftsTotal(undefined)).toBe(0);
	});

	it("rounds rostered minutes to whole hours", () => {
		expect(rosteredHours(75_000)).toBe(1250);
		expect(rosteredHours(89)).toBe(1);
		expect(rosteredHours(29)).toBe(0);
	});

	it("judges the week from today to six days on", () => {
		expect(comingWeek(new Date(2026, 11, 28))).toEqual({
			from: "2026-12-28",
			to: "2027-01-03",
		});
	});
});
