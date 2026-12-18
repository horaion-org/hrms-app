import type { Meta, StoryObj } from "@storybook/react-vite";
import { AdvisoryHandledOutside } from "@/features/advisories/AdvisoryHandledOutside";
import { advisorySectionsOf } from "@/features/advisories/advisoryScreen";
import { ADVISORIES_FIXTURE } from "@/features/advisories/fixtures";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryHandledOutside",
	component: AdvisoryHandledOutside,
	parameters: { layout: "padded" },
	args: {
		advisories: advisorySectionsOf(ADVISORIES_FIXTURE).handledOutside,
	},
} satisfies Meta<typeof AdvisoryHandledOutside>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Folded: the count alone. Open it to see each headline. */
export const Folded: Story = {};
