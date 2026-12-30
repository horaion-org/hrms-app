import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { DISCREPANCY_ADVISORY } from "@/features/advisories/fixtures";
import { isGuidance, statusTagOf } from "@/features/advisories/regulationWords";
import { authTestI18n } from "@/features/auth/testingI18n";

const english = authTestI18n.t.bind(authTestI18n) as unknown as TFunction;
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

describe("statusTagOf", () => {
	it.each([
		["ANNOUNCED", "Announced"],
		["PROPOSED", "Proposed"],
		["IN_FORCE", undefined],
		["WITHDRAWN", undefined],
		["UNKNOWN", undefined],
	] as const)("tags %s as %s", (status, tag) => {
		expect(statusTagOf({ ...REGULATION, status }, english)).toBe(tag);
	});

	it("has no tag without a regulation", () => {
		expect(statusTagOf(null, english)).toBeUndefined();
	});
});
