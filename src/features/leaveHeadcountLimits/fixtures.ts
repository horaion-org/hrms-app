import type {
	JobTitleOption,
	LeaveHeadcountLimit,
	LeaveHeadcountLimits,
	LeaveTypeChoice,
} from "@/features/leaveHeadcountLimits/api";

/** The leave types the fixtures' company offers. */
export const LEAVE_TYPE_CHOICE_FIXTURES: Array<LeaveTypeChoice> = [
	{ leaveTypeId: "lt-annual", code: "ANNUAL", name: "Annual leave" },
	{ leaveTypeId: "lt-unpaid", code: "UNPAID", name: "Unpaid leave" },
	{ leaveTypeId: "lt-sick", code: "SICK", name: "Sick leave" },
];

/** Kitchen's cook and Bar's bartender, by Department and name as the API sorts them. */
export const BARTENDER: JobTitleOption = {
	jobTitleId: "jt-bartender",
	jobTitleName: "Bartender",
	departmentId: "d-bar",
	departmentName: "Bar",
};
export const COOK: JobTitleOption = {
	jobTitleId: "jt-cook",
	jobTitleName: "Cook",
	departmentId: "d-kitchen",
	departmentName: "Kitchen",
};

/** A limit for tests and stories, whole company and always; override what the case needs. */
export const leaveHeadcountLimitFixture = (
	overrides: Partial<LeaveHeadcountLimit> = {}
): LeaveHeadcountLimit => ({
	leaveHeadcountLimitId: "lhl-company",
	maxPeopleOnLeave: 6,
	appliesToBranches: [],
	appliesToDepartments: [],
	appliesToJobTitles: [],
	periodStartDate: null,
	periodEndDate: null,
	repeatsEveryYear: false,
	countedLeaveTypes: LEAVE_TYPE_CHOICE_FIXTURES,
	actionWhenLimitReached: "ALLOW_WITH_WARNING",
	canEdit: true,
	...overrides,
});

/**
 * Three limits as a Kitchen admin sees them: the whole company's (theirs to
 * read, not to change), two cooks at most, and no leave in Kitchen over
 * Christmas, every year.
 */
export const LEAVE_HEADCOUNT_LIMITS_FIXTURE: LeaveHeadcountLimits = {
	limits: [
		leaveHeadcountLimitFixture({ canEdit: false }),
		leaveHeadcountLimitFixture({
			leaveHeadcountLimitId: "lhl-cook",
			maxPeopleOnLeave: 2,
			appliesToJobTitles: [COOK],
			actionWhenLimitReached: "BLOCK_REQUEST",
		}),
		leaveHeadcountLimitFixture({
			leaveHeadcountLimitId: "lhl-christmas",
			maxPeopleOnLeave: 0,
			appliesToDepartments: [
				{
					departmentId: "d-kitchen",
					departmentName: "Kitchen",
					branchId: "b-orchard",
					branchName: "Orchard",
				},
			],
			periodStartDate: "2026-12-24",
			periodEndDate: "2026-12-26",
			repeatsEveryYear: true,
			actionWhenLimitReached: "BLOCK_REQUEST",
		}),
	],
	leaveTypeOptions: LEAVE_TYPE_CHOICE_FIXTURES,
	jobTitleOptions: [BARTENDER, COOK],
};
