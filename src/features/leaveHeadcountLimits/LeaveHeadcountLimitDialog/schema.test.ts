import i18n from "i18next";
import { describe, expect, it } from "vitest";
import "@/common/i18n";
import type { ManageableReach } from "@/features/leaveDurations/manageableReach";
import {
	COOK,
	LEAVE_TYPE_CHOICE_FIXTURES,
	leaveHeadcountLimitFixture,
} from "@/features/leaveHeadcountLimits/fixtures";
import {
	initialLeaveHeadcountLimitValues,
	leaveHeadcountLimitBodyOf,
	leaveHeadcountLimitSchema,
	type LeaveHeadcountLimitValues,
} from "@/features/leaveHeadcountLimits/LeaveHeadcountLimitDialog/schema";

const schema = leaveHeadcountLimitSchema(i18n.getFixedT("en"));
const REACH: ManageableReach = {
	reaches: ["COMPANY", "BRANCHES", "DEPARTMENTS"],
	choices: { branches: [], departments: [] },
};
const NEW_LIMIT: LeaveHeadcountLimitValues = {
	...initialLeaveHeadcountLimitValues(undefined, REACH),
	countedLeaveTypeIds: ["lt-annual"],
};
const CHRISTMAS = {
	period: "BETWEEN_DATES",
	periodStartDate: "2026-12-24",
	periodEndDate: "2026-12-26",
} as const;

/** The refusals of `values`, by field. */
const refusalsOf = (
	values: Partial<LeaveHeadcountLimitValues>
): Record<string, string> =>
	Object.fromEntries(
		(schema.safeParse({ ...NEW_LIMIT, ...values }).error?.issues ?? []).map(
			(issue) => [issue.path.join("."), issue.message]
		)
	);

describe("the limit form's rules", () => {
	it.each([
		["a new limit as it starts", {}],
		["two dates", CHRISTMAS],
		["one single day", { ...CHRISTMAS, periodEndDate: "2026-12-24" }],
		[
			"1 January to 31 December, every year",
			{
				period: "BETWEEN_DATES",
				periodStartDate: "2027-01-01",
				periodEndDate: "2027-12-31",
				repeatsEveryYear: true,
			},
		],
		[
			"more than a year that does not repeat",
			{ ...CHRISTMAS, periodEndDate: "2028-01-05" },
		],
		[
			"dates left over from before Always was chosen",
			{ periodStartDate: "2026-12-24", periodEndDate: "" },
		],
	] as Array<[string, Partial<LeaveHeadcountLimitValues>]>)(
		"allow %s",
		(_, values) => {
			expect(refusalsOf(values)).toEqual({});
		}
	);

	it.each([
		[{ byJobTitle: true }, { jobTitleIds: "Choose at least one job title." }],
		[
			{
				reach: { appliesTo: "DEPARTMENTS", branchIds: [], departmentIds: [] },
			},
			{ "reach.departmentIds": "Choose at least one department." },
		],
		[
			{ countedLeaveTypeIds: [] },
			{ countedLeaveTypeIds: "Choose at least one leave type." },
		],
		[
			{ period: "BETWEEN_DATES" },
			{
				periodStartDate: "Choose a date.",
				periodEndDate: "Choose a date.",
			},
		],
		[
			{ ...CHRISTMAS, periodEndDate: "2026-12-23" },
			{ periodEndDate: "The end can’t be before the start." },
		],
		[
			{ ...CHRISTMAS, periodEndDate: "2027-12-24", repeatsEveryYear: true },
			{ periodEndDate: "A period that repeats must be shorter than a year." },
		],
	] as Array<[Partial<LeaveHeadcountLimitValues>, Record<string, string>]>)(
		"refuse %o",
		(values, refusals) => {
			expect(refusalsOf(values)).toEqual(refusals);
		}
	);
});

it("starts a new limit with no leave type chosen", () => {
	expect(
		initialLeaveHeadcountLimitValues(undefined, REACH).countedLeaveTypeIds
	).toEqual([]);
});

describe("what the form sends", () => {
	it("sends no unit, title or date for a new whole-company limit", () => {
		expect(leaveHeadcountLimitBodyOf(NEW_LIMIT)).toEqual({
			maxPeopleOnLeave: 2,
			appliesToBranchIds: [],
			appliesToDepartmentIds: [],
			appliesToJobTitleIds: [],
			periodStartDate: null,
			periodEndDate: null,
			repeatsEveryYear: false,
			countedLeaveTypeIds: ["lt-annual"],
			actionWhenLimitReached: "BLOCK_REQUEST",
		});
	});

	it("leaves out the dates and repeat once Always is chosen, and titles once a unit is", () => {
		expect(
			leaveHeadcountLimitBodyOf({
				...NEW_LIMIT,
				reach: { appliesTo: "BRANCHES", branchIds: ["b-1"], departmentIds: [] },
				jobTitleIds: ["jt-cook"],
				periodStartDate: "2026-12-24",
				periodEndDate: "2026-12-26",
				repeatsEveryYear: true,
			})
		).toMatchObject({
			appliesToBranchIds: ["b-1"],
			appliesToJobTitleIds: [],
			periodStartDate: null,
			periodEndDate: null,
			repeatsEveryYear: false,
		});
	});

	it("sends an edited limit back as it was when nothing changes", () => {
		const editing = leaveHeadcountLimitFixture({
			maxPeopleOnLeave: 0,
			appliesToJobTitles: [COOK],
			periodStartDate: "2026-12-24",
			periodEndDate: "2026-12-26",
			repeatsEveryYear: true,
			countedLeaveTypes: LEAVE_TYPE_CHOICE_FIXTURES.slice(0, 1),
		});
		expect(
			leaveHeadcountLimitBodyOf(
				initialLeaveHeadcountLimitValues(editing, REACH)
			)
		).toEqual({
			maxPeopleOnLeave: 0,
			appliesToBranchIds: [],
			appliesToDepartmentIds: [],
			appliesToJobTitleIds: ["jt-cook"],
			periodStartDate: "2026-12-24",
			periodEndDate: "2026-12-26",
			repeatsEveryYear: true,
			countedLeaveTypeIds: ["lt-annual"],
			actionWhenLimitReached: "ALLOW_WITH_WARNING",
		});
	});
});
