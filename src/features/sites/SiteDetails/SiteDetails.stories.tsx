import { QueryClient } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { companyWideWorkspace } from "@/common/testing/effectiveWorkspace";
import {
	storyCompanyRoute,
	storyProviders,
} from "@/features/organisation/storyApi";
import { siteFixture } from "@/features/sites/fixtures";
import { SiteDetails } from "@/features/sites/SiteDetails";
import { workspaceQuery } from "@/features/workspace/api";

const client = new QueryClient({
	defaultOptions: { queries: { retry: false, staleTime: Infinity } },
});

const meta = {
	title: "Features/Sites/SiteDetails",
	component: SiteDetails,
	args: { site: siteFixture(), rosteredMinutes: 75_000, onEdit: fn() },
	// Decorators wrap outward: the route sits inside the query client `Can` reads.
	decorators: [storyCompanyRoute("c-1"), storyProviders(client)],
	beforeEach: ({ parameters }): void => {
		client.setQueryData(
			workspaceQuery.queryKey,
			companyWideWorkspace(
				(parameters["permissions"] as Array<string> | undefined) ?? [
					"branch:read",
					"branch:update",
				]
			)
		);
	},
} satisfies Meta<typeof SiteDetails>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A site with every detail set, and Edit for someone who may change it. */
export const Default: Story = {};

/** A site with only its client and address; the rest read as "—". */
export const Sparse: Story = {
	args: {
		site: siteFixture({
			siteType: null,
			contractStart: null,
			contractEnd: null,
			contractedHoursPerMonth: null,
			clientContactName: null,
			siteSupervisorMembershipId: null,
			requirements: null,
		}),
	},
};

/** Read only: no Edit without `branch:update` at the site's branch. */
export const ReadOnly: Story = { parameters: { permissions: ["branch:read"] } };
