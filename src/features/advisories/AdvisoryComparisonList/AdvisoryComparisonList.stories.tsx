import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { withMemoryRouter } from "@/components/utils/MemoryRouterHarness";
import { AdvisoryComparisonList } from "@/features/advisories/AdvisoryComparisonList";
import {
	ADVISORIES_FIXTURE,
	MANY_BREAKS_COMPARISON,
} from "@/features/advisories/fixtures";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryComparisonList",
	component: AdvisoryComparisonList,
	decorators: [withMemoryRouter],
	parameters: { layout: "padded" },
	args: { comparisons: ADVISORIES_FIXTURE.comparisons },
} satisfies Meta<typeof AdvisoryComparisonList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Read only: two that differ with their fix, two matches, one not set, each with its source. */
export const Reader: Story = {};

/** For people who may decide: a rule that differs offers Not applicable to us and Later. */
export const CanDecide: Story = {
	args: { decide: { onDecide: fn(), pending: false } },
};

/** Breaks differ on 63 shifts across two departments; open Shifts to see them. */
export const ManyBreaks: Story = {
	args: { comparisons: [MANY_BREAKS_COMPARISON] },
};
