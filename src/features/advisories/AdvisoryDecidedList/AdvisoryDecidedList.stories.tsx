import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { AdvisoryDecidedList } from "@/features/advisories/AdvisoryDecidedList";
import {
	BREAK_COMPARISON,
	DISCREPANCY_ADVISORY,
	LATER_DECISION,
} from "@/features/advisories/fixtures";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryDecidedList",
	component: AdvisoryDecidedList,
	parameters: { layout: "padded" },
	args: {
		comparisons: [{ ...BREAK_COMPARISON, decision: LATER_DECISION }],
		advisories: [
			{
				...DISCREPANCY_ADVISORY,
				decision: {
					...LATER_DECISION,
					decisionId: "dec-2",
					decision: "NOT_APPLICABLE",
					until: null,
				},
			},
		],
	},
} satisfies Meta<typeof AdvisoryDecidedList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Read only: what was decided, with no Undo. Open it to see each item. */
export const Reader: Story = {};

/** For people who may decide: each item can be undone. */
export const CanUndo: Story = {
	args: { undo: { onUndo: fn(), pending: false } },
};
