import { QueryClient } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { storyProviders, stubStoryApi } from "@/features/organisation/storyApi";
import { siteOfficersFixture } from "@/features/sites/fixtures";
import { SiteOfficerDialog } from "@/features/sites/SiteOfficerDialog";

const client = new QueryClient({
	defaultOptions: { queries: { retry: false } },
});
const meta = {
	title: "Features/Sites/SiteOfficerDialog",
	component: SiteOfficerDialog,
	args: {
		companyId: "story-company",
		siteCode: "CBP",
		onSubmit: fn(() => Promise.resolve()),
		onClose: fn(),
	},
	decorators: [storyProviders(client)],
	beforeEach: (): (() => void) => stubStoryApi([], false, client),
} satisfies Meta<typeof SiteOfficerDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Adding: the person, then approved or not to be deployed, the date (today) and a note. */
export const Add: Story = {};

/** Changing an entry: the person stays. */
export const Change: Story = { args: { editing: siteOfficersFixture()[1] } };
