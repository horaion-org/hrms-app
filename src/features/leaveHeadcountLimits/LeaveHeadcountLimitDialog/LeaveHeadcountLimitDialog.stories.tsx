import { QueryClient } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import type { ManageableReach } from "@/features/leaveDurations/manageableReach";
import {
	BARTENDER,
	COOK,
	LEAVE_TYPE_CHOICE_FIXTURES,
	leaveHeadcountLimitFixture,
} from "@/features/leaveHeadcountLimits/fixtures";
import {
	LeaveHeadcountLimitDialog,
	type LeaveHeadcountLimitDialogProps,
} from "@/features/leaveHeadcountLimits/LeaveHeadcountLimitDialog";
import { storyProviders } from "@/features/organisation/storyApi";

/** Orchard with Bar and Kitchen. */
const COMPANY_ADMIN: ManageableReach = {
	reaches: ["COMPANY", "BRANCHES", "DEPARTMENTS"],
	choices: {
		branches: [
			{
				branchId: "b-orchard",
				name: "Orchard",
				country: "SG",
				status: "ACTIVE",
			},
		],
		departments: [
			{
				departmentId: "d-bar",
				name: "Bar",
				branchId: "b-orchard",
				branchName: "Orchard",
				country: "SG",
				status: "ACTIVE",
			},
			{
				departmentId: "d-kitchen",
				name: "Kitchen",
				branchId: "b-orchard",
				branchName: "Orchard",
				country: "SG",
				status: "ACTIVE",
			},
		],
	},
};

/** Kitchen's admin: Chosen departments only, with Kitchen. */
const KITCHEN_ADMIN: ManageableReach = {
	reaches: ["DEPARTMENTS"],
	choices: {
		branches: [],
		departments: COMPANY_ADMIN.choices.departments.slice(1),
	},
};

const client = new QueryClient({
	defaultOptions: { queries: { retry: false } },
});
const meta = {
	title: "Features/LeaveHeadcountLimits/LeaveHeadcountLimitDialog",
	component: LeaveHeadcountLimitDialog,
	args: {
		reach: COMPANY_ADMIN,
		leaveTypeOptions: LEAVE_TYPE_CHOICE_FIXTURES,
		jobTitles: [BARTENDER, COOK],
		onClose: fn(),
		onSave: fn<LeaveHeadcountLimitDialogProps["onSave"]>(() =>
			Promise.resolve()
		),
	},
	decorators: [storyProviders(client)],
} satisfies Meta<typeof LeaveHeadcountLimitDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A company admin's new limit: the whole company, always, blocking, no leave type ticked yet. */
export const CompanyAdminAdds: Story = {};

/** A Kitchen admin's new limit: their department or its job titles, Kitchen picked. */
export const DepartmentAdminAdds: Story = {
	args: { reach: KITCHEN_ADMIN, jobTitles: [COOK] },
};

/** Editing two cooks at most, counting a leave type switched off since. */
export const EditByJobTitle: Story = {
	args: {
		editing: leaveHeadcountLimitFixture({
			leaveHeadcountLimitId: "lhl-cook",
			maxPeopleOnLeave: 2,
			appliesToJobTitles: [COOK],
			countedLeaveTypes: [
				...LEAVE_TYPE_CHOICE_FIXTURES.slice(0, 1),
				{ leaveTypeId: "lt-study", code: "STUDY", name: "Study leave" },
			],
		}),
	},
};

/** Editing no leave over Christmas, every year. */
export const EditBetweenDates: Story = {
	args: {
		editing: leaveHeadcountLimitFixture({
			leaveHeadcountLimitId: "lhl-christmas",
			maxPeopleOnLeave: 0,
			periodStartDate: "2026-12-24",
			periodEndDate: "2026-12-26",
			repeatsEveryYear: true,
			actionWhenLimitReached: "BLOCK_REQUEST",
		}),
	},
};
