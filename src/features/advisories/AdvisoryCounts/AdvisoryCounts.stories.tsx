import type { Meta, StoryObj } from "@storybook/react-vite";
import { AdvisoryCounts } from "@/features/advisories/AdvisoryCounts";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryCounts",
	component: AdvisoryCounts,
	parameters: { layout: "padded" },
	args: { counts: { toFix: 3, comingUp: 1, matches: 1 } },
} satisfies Meta<typeof AdvisoryCounts>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Something to fix, drawn to draw the eye. */
export const SomethingToFix: Story = {};

/** Nothing to fix: the figure is drawn quietly. */
export const NothingToFix: Story = {
	args: { counts: { toFix: 0, comingUp: 3, matches: 4 } },
};
