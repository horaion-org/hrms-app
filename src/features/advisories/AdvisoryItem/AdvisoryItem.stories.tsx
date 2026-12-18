import type { Meta, StoryObj } from "@storybook/react-vite";
import { AdvisoryItem } from "@/features/advisories/AdvisoryItem";
import { ADVISORIES_FIXTURE } from "@/features/advisories/fixtures";
import "@/common/i18n";

const [discrepancy, upcoming, awareness] = ADVISORIES_FIXTURE.advisories;

const meta = {
	title: "Features/Advisories/AdvisoryItem",
	component: AdvisoryItem,
	parameters: { layout: "padded" },
	args: { advisory: discrepancy! },
} satisfies Meta<typeof AdvisoryItem>;

export default meta;
type Story = StoryObj<typeof meta>;

/** High priority, new, with a date to act by, an action and a source. */
export const NewDiscrepancy: Story = {};

/** No action; the source alone behind Details. */
export const UpcomingChange: Story = { args: { advisory: upcoming! } };

/** No action and no source: no Details at all. */
export const ForYourAwareness: Story = { args: { advisory: awareness! } };
