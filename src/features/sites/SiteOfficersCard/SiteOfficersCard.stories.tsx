import { QueryClient } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { storyProviders } from "@/features/organisation/storyApi";
import { siteFixture, siteOfficersFixture } from "@/features/sites/fixtures";
import { SiteOfficersCard } from "@/features/sites/SiteOfficersCard";

const COMPANY = "story-company";
const client = new QueryClient({
	defaultOptions: { queries: { retry: false, staleTime: Infinity } },
});
const SITES_KEY = ["organisation", COMPANY, "sites", "b-1"];
client.setQueryData(
	[...SITES_KEY, "site-cbp", "officers"],
	siteOfficersFixture()
);
client.setQueryData([...SITES_KEY, "site-mbt", "officers"], []);

const cbp = siteFixture({
	siteId: "site-cbp",
	code: "CBP",
	name: "Changi Business Park",
	approvedOfficersOnly: true,
});

const meta = {
	title: "Features/Sites/SiteOfficersCard",
	component: SiteOfficersCard,
	parameters: { layout: "padded" },
	args: { companyId: COMPANY, site: cbp, className: "max-w-3xl" },
	decorators: [storyProviders(client)],
} satisfies Meta<typeof SiteOfficersCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** One officer approved and one not to be deployed, each with its date and note. */
export const Default: Story = {};

/** A site with nobody listed yet. */
export const Empty: Story = { args: { site: siteFixture() } };
