import { QueryClient } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { companyWideWorkspace } from "@/common/testing/effectiveWorkspace";
import {
	storyCompanyRoute,
	storyProviders,
	stubStoryApi,
} from "@/features/organisation/storyApi";
import {
	POST_DEPARTMENT,
	postFixture,
	siteFixture,
} from "@/features/sites/fixtures";
import { PostDialog } from "@/features/sites/PostDialog";
import { workspaceQuery } from "@/features/workspace/api";

const client = new QueryClient({
	defaultOptions: { queries: { retry: false } },
});

const meta = {
	title: "Features/Sites/PostDialog",
	component: PostDialog,
	args: { companyId: "c-1", site: siteFixture(), onClose: fn() },
	decorators: [storyCompanyRoute("c-1"), storyProviders(client)],
	beforeEach: ({ parameters }): (() => void) => {
		client.setQueryData(
			workspaceQuery.queryKey,
			companyWideWorkspace(
				(parameters["permissions"] as Array<string> | undefined) ?? [
					"branch:update",
					"department:read",
					"shift:create",
				]
			)
		);
		return stubStoryApi(
			[{ path: "/departments", content: [POST_DEPARTMENT] }],
			Boolean(parameters["pending"]),
			client
		);
	},
} satisfies Meta<typeof PostDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A new post with its shifts from a preset: 12-hour day and night by default. */
export const Create: Story = {};

/** Without `shift:create`, the post is saved alone and a scheduler adds its shifts. */
export const WithoutShifts: Story = {
	parameters: { permissions: ["branch:update", "department:read"] },
};

/** Editing a post: no preset; its status is offered. */
export const Edit: Story = { args: { editing: postFixture() } };
