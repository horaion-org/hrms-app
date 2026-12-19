import { QueryClient } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { storyProviders } from "@/features/organisation/storyApi";
import { AssignedSiteCard } from "@/features/people/AssignedSiteCard";
import type { MemberProfileDetail } from "@/features/people/api";
import { storyCompany } from "@/features/people/storyCompany";
import {
	siteAssignmentFixture,
	siteSummaryOf,
	sitesFixture,
} from "@/features/sites/fixtures";

const COMPANY = "story-company";
const client = new QueryClient({
	defaultOptions: { queries: { retry: false, staleTime: Infinity } },
});
client.setQueryData(
	["people", COMPANY, "profile", "m-1", "site"],
	siteAssignmentFixture()
);
client.setQueryData(
	["organisation", COMPANY, "sites", "list", { status: "ACTIVE" }],
	{ items: sitesFixture().slice(0, 2).map(siteSummaryOf), total: 2 }
);

const meta = {
	title: "Features/People/AssignedSiteCard",
	component: AssignedSiteCard,
	parameters: {
		layout: "padded",
		permissions: ["member_profile:read", "branch:read"],
	},
	args: {
		companyId: COMPANY,
		className: "max-w-xl",
		changeable: false,
		profile: {
			membershipId: "m-1",
			displayName: "Kent Chua",
			branchId: "b-1",
			departmentId: "d-1",
		} as MemberProfileDetail,
	},
	decorators: [storyCompany(client, COMPANY), storyProviders(client)],
} satisfies Meta<typeof AssignedSiteCard>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Read-only: the site's code and name. */
export const Default: Story = {};

/** For someone who may change it: a choice of the active sites, saved on change. */
export const Changeable: Story = { args: { changeable: true } };
