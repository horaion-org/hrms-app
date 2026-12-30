import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { affectedShiftsOf } from "@/features/advisories/affectedShifts";
import type { AdvisoryRelatedRule } from "@/features/advisories/api";
import {
	BREAK_COMPARISON,
	DAILY_HOURS_COMPARISON,
	HOUSEKEEPING_SHIFT_RULE,
	MORNING_SHIFT_RULE,
} from "@/features/advisories/fixtures";
import { authTestI18n } from "@/features/auth/testingI18n";

const english = authTestI18n.t.bind(authTestI18n) as unknown as TFunction;

const labelsOf = (rules: Array<AdvisoryRelatedRule>): Array<string> =>
	affectedShiftsOf({ ...BREAK_COMPARISON, rules }, english).map(
		(shift) => shift.label
	);

describe("affectedShiftsOf", () => {
	it("names each shift and its length, without the department they share", () => {
		expect(labelsOf(BREAK_COMPARISON.rules)).toEqual([
			"Morning · 8 hours",
			"Evening · 7.5 hours",
		]);
	});

	it("names the departments when they differ", () => {
		expect(labelsOf([MORNING_SHIFT_RULE, HOUSEKEEPING_SHIFT_RULE])).toEqual([
			"Morning · Kitchen · 8 hours",
			"Night · Housekeeping · 12 hours",
		]);
	});

	it("leaves the length out when the API sends none", () => {
		expect(labelsOf([{ ...MORNING_SHIFT_RULE, lengthMinutes: null }])).toEqual([
			"Morning",
		]);
	});

	it("links each shift to its own screen", () => {
		const [morning] = affectedShiftsOf(BREAK_COMPARISON, english);

		expect(morning).toMatchObject({
			key: MORNING_SHIFT_RULE.ruleId,
			link: {
				to: "/scheduling",
				search: { view: "shifts", shift: MORNING_SHIFT_RULE.ruleId },
			},
		});
	});

	it("says a shift no longer exists, with no link", () => {
		const deleted = {
			...MORNING_SHIFT_RULE,
			name: null,
			departmentId: null,
			departmentName: null,
			branchId: null,
			lengthMinutes: null,
		};

		expect(
			affectedShiftsOf({ ...BREAK_COMPARISON, rules: [deleted] }, english)
		).toEqual([
			{
				key: MORNING_SHIFT_RULE.ruleId,
				label: "Rule no longer exists",
				link: undefined,
			},
		]);
	});

	it("lists none for a comparison about another rule, or shifts that match", () => {
		expect(affectedShiftsOf(DAILY_HOURS_COMPARISON, english)).toEqual([]);
		expect(labelsOf([{ ...MORNING_SHIFT_RULE, relation: "MATCHES" }])).toEqual(
			[]
		);
	});
});
