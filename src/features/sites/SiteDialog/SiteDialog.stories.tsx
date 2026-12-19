import { QueryClient } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { companyWideWorkspace } from "@/common/testing/effectiveWorkspace";
import {
	storyCompanyRoute,
	storyProviders,
	stubStoryApi,
} from "@/features/organisation/storyApi";
import { SITE_BRANCH, siteFixture } from "@/features/sites/fixtures";
import { SiteDialog } from "@/features/sites/SiteDialog";
import { workspaceQuery } from "@/features/workspace/api";

const client = new QueryClient({
	defaultOptions: { queries: { retry: false } },
});

const meta = {
	title: "Features/Sites/SiteDialog",
	component: SiteDialog,
	args: { companyId: "c-1", onClose: fn() },
	decorators: [storyCompanyRoute("c-1"), storyProviders(client)],
	beforeEach: ({ parameters }): (() => void) => {
		client.setQueryData(
			workspaceQuery.queryKey,
			companyWideWorkspace(["branch:read", "branch:update"])
		);
		return stubStoryApi(
			[{ path: "/branches", content: [SITE_BRANCH] }],
			Boolean(parameters["pending"]),
			client
		);
	},
} satisfies Meta<typeof SiteDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A new site: its branch, code and details. */
export const Create: Story = {};

/** Editing keeps the code and branch, and offers the status. */
export const Edit: Story = { args: { editing: siteFixture() } };
