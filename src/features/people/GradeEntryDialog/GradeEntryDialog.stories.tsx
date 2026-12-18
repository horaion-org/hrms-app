import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import "@/common/i18n";
import { gradeLadderFixture } from "@/features/grades/fixtures";
import { GradeEntryDialog } from "@/features/people/GradeEntryDialog";

const meta = {
	title: "Features/People/GradeEntryDialog",
	component: GradeEntryDialog,
	args: {
		name: "Kent Chua",
		grades: gradeLadderFixture(),
		onSubmit: fn(() => Promise.resolve()),
		onClose: fn(),
	},
} satisfies Meta<typeof GradeEntryDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A grade from today, unless another day is chosen. */
export const Default: Story = {};

/** No active grade on the ladder yet. */
export const NoGrades: Story = { args: { grades: [] } };
