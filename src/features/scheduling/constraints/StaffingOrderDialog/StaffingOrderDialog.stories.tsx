import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { STAFFING_MUST_FIXTURES } from "@/features/scheduling/constraints/fixtures";
import { StaffingOrderDialog } from "@/features/scheduling/constraints/StaffingOrderDialog";
import "@/common/i18n";

const meta = {
	title: "Features/Scheduling/Constraints/StaffingOrderDialog",
	component: StaffingOrderDialog,
	args: { rules: STAFFING_MUST_FIXTURES, onSave: fn(), onClose: fn() },
} satisfies Meta<typeof StaffingOrderDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Before any order is saved: by name, and it says so. */
export const NotSetYet: Story = {};

/** With a saved order. */
export const Ordered: Story = {
	args: {
		rules: STAFFING_MUST_FIXTURES.map((rule, index) => ({
			...rule,
			staffingRank: index + 1,
		})),
	},
};

/** The rules changed underneath: the list is already the fresh one. */
export const Refused: Story = {
	args: { error: "The list changed. Check it and save again." },
};

export const Saving: Story = { args: { submitting: true } };
