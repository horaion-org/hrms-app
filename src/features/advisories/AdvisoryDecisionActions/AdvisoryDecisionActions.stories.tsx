import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { AdvisoryDecisionActions } from "@/features/advisories/AdvisoryDecisionActions";
import { BREAK_COMPARISON } from "@/features/advisories/fixtures";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryDecisionActions",
	component: AdvisoryDecisionActions,
	parameters: { layout: "padded" },
	args: {
		subjectKey: BREAK_COMPARISON.subjectKey,
		name: "Break during a shift",
		decide: { onDecide: fn(), pending: false },
	},
} satisfies Meta<typeof AdvisoryDecisionActions>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The menu closed; open it to see both decisions. */
export const Offered: Story = {};

/** A decision on its way: the menu waits for it. */
export const Deciding: Story = {
	args: { decide: { onDecide: fn(), pending: true } },
};
