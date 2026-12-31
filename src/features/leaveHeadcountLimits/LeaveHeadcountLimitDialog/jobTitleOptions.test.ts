import { describe, expect, it } from "vitest";
import { BARTENDER, COOK } from "@/features/leaveHeadcountLimits/fixtures";
import {
	jobTitleOptions,
	offeredJobTitles,
} from "@/features/leaveHeadcountLimits/LeaveHeadcountLimitDialog/jobTitleOptions";
import type { DepartmentChoice } from "@/features/workspace/unitChoices";

const BAKER = { ...COOK, jobTitleId: "jt-baker", jobTitleName: "Baker" };
const MARINA_COOK = {
	...COOK,
	jobTitleId: "jt-marina-cook",
	departmentId: "d-marina-kitchen",
};
const kitchenOf = (
	departmentId: string,
	branchName: string
): DepartmentChoice => ({
	departmentId,
	name: "Kitchen",
	branchId: `b-${branchName}`,
	branchName,
	country: "SG",
	status: "ACTIVE",
});

describe("offeredJobTitles", () => {
	it("adds the edited limit's own title no longer listed, by department then name", () => {
		expect(offeredJobTitles([COOK, BARTENDER], [COOK, BAKER])).toEqual([
			BARTENDER,
			BAKER,
			COOK,
		]);
	});
});

describe("jobTitleOptions", () => {
	it("heads each department's titles with its name", () => {
		expect(jobTitleOptions([BARTENDER, COOK], [])).toEqual([
			{ value: "jt-bartender", label: "Bartender", group: "Bar" },
			{ value: "jt-cook", label: "Cook", group: "Kitchen" },
		]);
	});

	it("tells two departments of the same name apart by their branch", () => {
		const groups = jobTitleOptions(
			[COOK, MARINA_COOK],
			[
				kitchenOf("d-kitchen", "Orchard"),
				kitchenOf("d-marina-kitchen", "Marina"),
			]
		).map((option) => option.group);
		expect(groups).toEqual(["Kitchen · Orchard", "Kitchen · Marina"]);
	});
});
