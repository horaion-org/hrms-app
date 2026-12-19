import { describe, expect, it } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import { coverageText, officersPerDay } from "@/features/sites/coverage";
import { postsFixture } from "@/features/sites/fixtures";
import { PRESETS, type ShiftSlot } from "@/features/sites/shiftPresets";

const t = authTestI18n.t;

type CoverageShift = Parameters<typeof coverageText>[0][number];

const shiftsOf = (slots: ReadonlyArray<ShiftSlot>): Array<CoverageShift> =>
	slots.map((slot) => ({
		startTime: slot.start,
		endTime: slot.end,
		days: [...slot.days],
	}));

describe("post coverage", () => {
	it("reads day and night 12-hour shifts as round the clock", () => {
		expect(coverageText(shiftsOf(PRESETS.dayNight12), t)).toBe(
			"24/7 · 12h D/N"
		);
		expect(coverageText(shiftsOf(PRESETS.threeEight), t)).toBe("24/7 · 8h");
	});

	it("reads shifts every day but not round the clock as their span and length", () => {
		expect(coverageText(shiftsOf(PRESETS.threeEight.slice(0, 2)), t)).toBe(
			"07:00–23:00 · 8h"
		);
	});

	it("reads shifts on some days as their days and span", () => {
		expect(coverageText(shiftsOf(PRESETS.dayOnly), t)).toBe(
			"Mon–Sat · 08:00–20:00"
		);
	});

	it("reads no shifts as a dash", () => {
		expect(coverageText([], t)).toBe("—");
	});
});

describe("officers a day", () => {
	it("sums each active post's officers per shift times its shifts on the busiest day", () => {
		const posts = postsFixture().map((post) =>
			post.postId === "post-cbp-p02"
				? { ...post, status: "INACTIVE" as const }
				: post
		);
		expect(
			officersPerDay(posts, {
				"post-mbt-p01": shiftsOf(PRESETS.dayNight12),
				"post-mbt-p02": shiftsOf(PRESETS.threeEight),
				"post-cbp-p01": shiftsOf(PRESETS.dayOnly),
				"post-cbp-p02": shiftsOf(PRESETS.dayNight12),
			})
		).toBe(2 * 2 + 1 * 3 + 1 * 1);
	});

	it("counts a post without shifts as none", () => {
		expect(officersPerDay(postsFixture(), {})).toBe(0);
	});
});
