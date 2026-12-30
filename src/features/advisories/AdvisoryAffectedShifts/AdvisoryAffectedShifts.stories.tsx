import type { Meta, StoryObj } from "@storybook/react-vite";
import { withMemoryRouter } from "@/components/utils/MemoryRouterHarness";
import { AdvisoryAffectedShifts } from "@/features/advisories/AdvisoryAffectedShifts";
import {
	BREAK_COMPARISON,
	MANY_BREAKS_COMPARISON,
} from "@/features/advisories/fixtures";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryAffectedShifts",
	component: AdvisoryAffectedShifts,
	decorators: [withMemoryRouter],
	parameters: { layout: "padded" },
	args: { comparison: BREAK_COMPARISON },
} satisfies Meta<typeof AdvisoryAffectedShifts>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Two shifts of one department, which is not repeated on each. */
export const OneDepartment: Story = {};

/** Fifty of 63 shifts across two departments; the rest are counted at the end. */
export const ManyShifts: Story = {
	args: { comparison: MANY_BREAKS_COMPARISON },
};
