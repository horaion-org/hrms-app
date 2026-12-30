import type { Meta, StoryObj } from "@storybook/react-vite";
import { AdvisoryDetails } from "@/features/advisories/AdvisoryDetails";
import { DISCREPANCY_ADVISORY } from "@/features/advisories/fixtures";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryDetails",
	component: AdvisoryDetails,
	parameters: { layout: "padded" },
	args: { advisory: DISCREPANCY_ADVISORY },
} satisfies Meta<typeof AdvisoryDetails>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Folded; open it to see the action, the source and its quote. */
export const ActionAndSource: Story = {};

/** No action suggested: the source alone. */
export const SourceOnly: Story = {
	args: { advisory: { ...DISCREPANCY_ADVISORY, suggestedAction: null } },
};
