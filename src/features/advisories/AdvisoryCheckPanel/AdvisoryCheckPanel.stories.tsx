import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { AdvisoryCheckPanel } from "@/features/advisories/AdvisoryCheckPanel";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryCheckPanel",
	component: AdvisoryCheckPanel,
	parameters: { layout: "padded" },
	args: {
		checkLine: {
			result: "NO_CHANGE",
			checkedOn: "2026-12-17",
			since: "2026-12-16T01:04:00Z",
		},
		notice: undefined,
		checkNow: { onRun: fn(), starting: false, refusal: undefined },
	},
} satisfies Meta<typeof AdvisoryCheckPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A quiet day, and Check now for those who may run one. */
export const QuietDay: Story = {};

/** A check in progress: Check now waits. */
export const Running: Story = { args: { notice: { kind: "running" } } };

/** The latest check failed; the earlier advisories stay. */
export const Failed: Story = {
	args: { notice: { kind: "failed", failure: "MODEL_UNAVAILABLE" } },
};

/** A press refused within the wait after a recent check. */
export const Refused: Story = {
	args: {
		checkNow: {
			onRun: fn(),
			starting: false,
			refusal: "Checked recently. Try again in 10 minutes.",
		},
	},
};

/** Without `advisory:run`, and before the first daily check. */
export const ReadOnlyNeverChecked: Story = {
	args: { checkLine: undefined, checkNow: undefined },
};
