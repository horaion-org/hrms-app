import { QueryClient } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { storyProviders } from "@/features/organisation/storyApi";
import { storyCompany } from "@/features/people/storyCompany";
import {
	CONSTRAINT_TYPE_OPTIONS,
	STAFFING_MUST_FIXTURES,
} from "@/features/scheduling/constraints/fixtures";
import { StaffingOrderAction } from "@/features/scheduling/constraints/StaffingOrderAction";
import {
	SCHEDULING_BRANCHES,
	schedulingWorkspace,
} from "@/features/scheduling/schedules/fixtures";
import { SCHEDULING_UNIT_RULES } from "@/features/scheduling/schedules/schedulesUnitRules";
import { resolveWorkspaceUnits } from "@/features/workspace/unitSelection";

const COMPANY = "c-1";
const PERMISSIONS = ["constraint:read", "constraint:update"];
const client = new QueryClient({
	defaultOptions: { queries: { retry: false, staleTime: Infinity } },
});

const meta = {
	title: "Features/Scheduling/Constraints/StaffingOrderAction",
	component: StaffingOrderAction,
	parameters: { layout: "padded", permissions: PERMISSIONS },
	args: {
		companyId: COMPANY,
		units: resolveWorkspaceUnits(
			schedulingWorkspace(PERMISSIONS),
			COMPANY,
			["constraint:read"],
			{ branchId: "b-1", departmentId: "d-1" },
			SCHEDULING_UNIT_RULES
		),
		constraints: STAFFING_MUST_FIXTURES,
		types: CONSTRAINT_TYPE_OPTIONS,
	},
	decorators: [
		storyCompany(client, COMPANY, SCHEDULING_BRANCHES),
		storyProviders(client),
	],
} satisfies Meta<typeof StaffingOrderAction>;

export default meta;

type Story = StoryObj<typeof meta>;

/** The link beside a section's Add; it opens the department's order. */
export const Default: Story = {};

/** Several departments in view and none chosen: a line says to choose one. */
export const NoDepartmentChosen: Story = {
	args: {
		units: resolveWorkspaceUnits(
			schedulingWorkspace(PERMISSIONS),
			COMPANY,
			["constraint:read"],
			{ branchId: "b-1" },
			SCHEDULING_UNIT_RULES
		),
	},
};
