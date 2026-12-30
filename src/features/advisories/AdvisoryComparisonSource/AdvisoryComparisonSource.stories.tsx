import type { Meta, StoryObj } from "@storybook/react-vite";
import { AdvisoryComparisonSource } from "@/features/advisories/AdvisoryComparisonSource";
import { OVERTIME_COMPARISON } from "@/features/advisories/fixtures";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryComparisonSource",
	component: AdvisoryComparisonSource,
	parameters: { layout: "padded" },
	args: {
		name: "Overtime a month",
		sourceLabel: OVERTIME_COMPARISON.sourceLabel,
		sourceUrl: OVERTIME_COMPARISON.sourceUrl,
	},
} satisfies Meta<typeof AdvisoryComparisonSource>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The citation, as a link to the law's page. */
export const Citation: Story = {};

/** No citation: the link reads Source. */
export const WordOnly: Story = { args: { sourceLabel: null } };

/** A page that was not https: the citation alone, with no link. */
export const WithoutLink: Story = { args: { sourceUrl: null } };
