import i18n from "i18next";
import { describe, expect, it } from "vitest";
import "@/common/i18n";
import {
	BARTENDER,
	COOK,
	leaveHeadcountLimitFixture,
} from "@/features/leaveHeadcountLimits/fixtures";
import {
	limitAppliesTo,
	limitWhen,
	limitWhere,
} from "@/features/leaveHeadcountLimits/limitWords";

const t = i18n.getFixedT("en");
const KITCHEN = {
	departmentId: "d-kitchen",
	departmentName: "Kitchen",
	branchId: "b-orchard",
	branchName: "Orchard",
};
const BAR = { ...KITCHEN, departmentId: "d-bar", departmentName: "Bar" };
const ORCHARD = { branchId: "b-orchard", branchName: "Orchard" };
const MARINA_COOK = {
	...COOK,
	jobTitleId: "jt-marina-cook",
	departmentId: "d-marina-kitchen",
};

describe("who and where a limit applies", () => {
	it.each([
		[{}, { kind: "WHOLE_COMPANY", names: [] }, "Whole company"],
		[
			{ appliesToBranches: [ORCHARD] },
			{ kind: "BRANCHES", names: ["Orchard"] },
			"Orchard (branch)",
		],
		[
			{ appliesToDepartments: [KITCHEN, BAR] },
			{ kind: "DEPARTMENTS", names: ["Bar", "Kitchen"] },
			"Kitchen, Bar",
		],
		[
			{ appliesToJobTitles: [COOK, BARTENDER] },
			{ kind: "JOB_TITLES", names: ["Bartender", "Cook"] },
			"Bar, Kitchen",
		],
		// Two Kitchens, each with its own Cook: the name is said once.
		[
			{ appliesToJobTitles: [COOK, MARINA_COOK] },
			{ kind: "JOB_TITLES", names: ["Cook"] },
			"Kitchen",
		],
	])("reads %o", (reach, appliesTo, where) => {
		const limit = leaveHeadcountLimitFixture(reach);
		expect(limitAppliesTo(limit)).toEqual(appliesTo);
		expect(limitWhere(limit, t)).toBe(where);
	});
});

describe("limitWhen", () => {
	const christmas = {
		periodStartDate: "2026-12-24",
		periodEndDate: "2027-01-02",
		repeatsEveryYear: false,
	};

	it("says always, the two dates, or the days that repeat", () => {
		expect(limitWhen(leaveHeadcountLimitFixture(), t, "en-GB")).toBe("Always");
		expect(limitWhen(christmas, t, "en-GB")).toBe("24 Dec 2026 – 2 Jan 2027");
		expect(
			limitWhen({ ...christmas, repeatsEveryYear: true }, t, "en-GB")
		).toBe("24 Dec to 2 Jan, every year");
	});

	it("says it in Spanish", () => {
		expect(
			limitWhen(
				{ ...christmas, repeatsEveryYear: true },
				i18n.getFixedT("es"),
				"es"
			)
		).toBe("Del 24 dic al 2 ene, cada año");
	});
});
