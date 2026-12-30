import type { Meta, StoryObj } from "@storybook/react-vite";
import { AdvisoryCheckPanel } from "@/features/advisories/AdvisoryCheckPanel";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryCheckPanel",
	component: AdvisoryCheckPanel,
	parameters: { layout: "padded" },
	args: {
		dailyCheckTime: "6:00 am",
		checkLine: {
			result: "NO_CHANGE",
			checkedOn: "2026-12-17",
		},
		comparedCounts: undefined,
		notice: undefined,
	},
} satisfies Meta<typeof AdvisoryCheckPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A quiet day, with when the daily check starts. */
export const QuietDay: Story = {};

/** How many rules the latest run checked against how many regulations. */
export const WithProof: Story = {
	args: { comparedCounts: { rules: 14, regulations: 32 } },
};

/** The API sends no start time: the line says only that checks run daily. */
export const NoStartTime: Story = { args: { dailyCheckTime: undefined } };

/** A check in progress. */
export const Running: Story = { args: { notice: { kind: "running" } } };

/** The latest check failed; the earlier advisories stay. */
export const Failed: Story = {
	args: { notice: { kind: "failed", failure: "MODEL_UNAVAILABLE" } },
};

/** Before the first daily check. */
export const NeverChecked: Story = { args: { checkLine: undefined } };
