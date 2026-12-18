import { describe, expect, it } from "vitest";
import { breakLawOf } from "@/features/advisories/breakLaw";
import {
	ADVISORIES_FIXTURE,
	BREAK_COMPARISON,
	NOTHING_YET_FIXTURE,
} from "@/features/advisories/fixtures";

describe("breakLawOf", () => {
	it("takes the law's hours and source from the break comparison", () => {
		expect(breakLawOf(ADVISORIES_FIXTURE)).toEqual({
			hours: 6,
			sourceUrl: BREAK_COMPARISON.sourceUrl,
		});
	});

	it("has none when the country has no break figure", () => {
		expect(breakLawOf(NOTHING_YET_FIXTURE)).toBeUndefined();
	});

	it("has none when the figure comes in a unit other than hours", () => {
		expect(
			breakLawOf({
				...NOTHING_YET_FIXTURE,
				comparisons: [{ ...BREAK_COMPARISON, unit: "UNKNOWN" }],
			})
		).toBeUndefined();
	});
});
