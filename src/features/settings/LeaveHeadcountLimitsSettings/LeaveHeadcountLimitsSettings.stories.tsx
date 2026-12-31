import { QueryClient } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { effectiveWorkspace } from "@/common/testing/effectiveWorkspace";
import {
	leaveHeadcountLimitsQuery,
	type LeaveHeadcountLimits,
} from "@/features/leaveHeadcountLimits/api";
import { LEAVE_HEADCOUNT_LIMITS_FIXTURE } from "@/features/leaveHeadcountLimits/fixtures";
import {
	storyCompanyRoute,
	storyProviders,
} from "@/features/organisation/storyApi";
import { LeaveHeadcountLimitsSettings } from "@/features/settings/LeaveHeadcountLimitsSettings";
import { workspaceQuery } from "@/features/workspace/api";

const COMPANY = "story-company";
const BOTH_KEYS = [
	"leave_headcount_limit:read",
	"leave_headcount_limit:update",
];
const client = new QueryClient({
	defaultOptions: { queries: { retry: false, staleTime: Infinity } },
});

/** Every limit editable, as a company admin reads them. */
const COMPANY_ADMIN_LIMITS: LeaveHeadcountLimits = {
	...LEAVE_HEADCOUNT_LIMITS_FIXTURE,
	limits: LEAVE_HEADCOUNT_LIMITS_FIXTURE.limits.map((limit) => ({
		...limit,
		canEdit: true,
	})),
};

type Parameters = {
	/** Keys held company-wide. */
	companyKeys?: Array<string>;
	/** Keys held at Kitchen only. */
	kitchenKeys?: Array<string>;
	limits?: LeaveHeadcountLimits;
};

const meta = {
	title: "Features/Settings/LeaveHeadcountLimitsSettings",
	component: LeaveHeadcountLimitsSettings,
	parameters: { layout: "padded" },
	args: { companyId: COMPANY },
	// Decorators wrap outward: the route sits inside the query client the card reads.
	decorators: [storyCompanyRoute(COMPANY), storyProviders(client)],
	beforeEach: ({ parameters }): void => {
		const given = parameters as Parameters;
		client.setQueryData(
			workspaceQuery.queryKey,
			effectiveWorkspace({
				companies: [
					{
						uuid: COMPANY,
						name: "Story company",
						permissions: given.companyKeys ?? BOTH_KEYS,
						branches: [
							{
								uuid: "b-orchard",
								name: "Orchard",
								status: "ACTIVE",
								country: "SG",
								permissions: [],
								departments: [
									{
										uuid: "d-kitchen",
										name: "Kitchen",
										status: "ACTIVE",
										permissions: given.kitchenKeys ?? [],
									},
									{
										uuid: "d-bar",
										name: "Bar",
										status: "ACTIVE",
										permissions: [],
									},
								],
							},
						],
					},
				],
			})
		);
		client.setQueryData(
			leaveHeadcountLimitsQuery(COMPANY).queryKey,
			given.limits ?? COMPANY_ADMIN_LIMITS
		);
	},
} satisfies Meta<typeof LeaveHeadcountLimitsSettings>;

export default meta;

type Story = StoryObj<typeof meta>;

/** A company admin: three limits, each with its actions. */
export const CompanyAdmin: Story = {};

/** Kitchen's admin: the whole company's limit is locked; Kitchen's two are theirs. */
export const DepartmentAdmin: Story = {
	parameters: {
		companyKeys: [],
		kitchenKeys: BOTH_KEYS,
		limits: LEAVE_HEADCOUNT_LIMITS_FIXTURE,
	},
};

/** Read-only: leave_headcount_limit:read without :update. */
export const ReadOnly: Story = {
	parameters: { companyKeys: ["leave_headcount_limit:read"] },
};

/** No limits yet. */
export const Empty: Story = {
	parameters: { limits: { ...LEAVE_HEADCOUNT_LIMITS_FIXTURE, limits: [] } },
};
