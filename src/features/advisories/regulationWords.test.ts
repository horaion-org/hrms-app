import { describe, expect, it } from "vitest";
import { DISCREPANCY_ADVISORY } from "@/features/advisories/fixtures";
import { isGuidance } from "@/features/advisories/regulationWords";

const REGULATION = DISCREPANCY_ADVISORY.regulation!;

describe("isGuidance", () => {
	it.each([
		["LAW", false],
		["REGULATION", false],
		["OFFICIAL_GUIDELINE", true],
		["INDUSTRY_AGREEMENT", true],
		["UNKNOWN", false],
	] as const)("reads %s as %s", (legalWeight, guidance) => {
		expect(isGuidance({ ...REGULATION, legalWeight })).toBe(guidance);
	});

	it("is not guidance without a regulation", () => {
		expect(isGuidance(null)).toBe(false);
	});
});
