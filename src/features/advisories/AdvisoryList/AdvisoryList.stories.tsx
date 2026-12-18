import type { Meta, StoryObj } from "@storybook/react-vite";
import { withMemoryRouter } from "@/components/utils/MemoryRouterHarness";
import { AdvisoryList } from "@/features/advisories/AdvisoryList";
import { ADVISORIES_FIXTURE } from "@/features/advisories/fixtures";
import "@/common/i18n";

const [discrepancy] = ADVISORIES_FIXTURE.advisories;

const meta = {
	title: "Features/Advisories/AdvisoryList",
	component: AdvisoryList,
	decorators: [withMemoryRouter],
	parameters: { layout: "padded" },
	args: { advisories: ADVISORIES_FIXTURE.advisories },
} satisfies Meta<typeof AdvisoryList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** One advisory of each type. */
export const OneOfEach: Story = {};

/** Seven discrepancies: five show, the rest behind Show all. */
export const LongGroup: Story = {
	args: {
		advisories: Array.from({ length: 7 }, (_, index) => ({
			...discrepancy!,
			advisoryId: `adv-${index}`,
		})),
	},
};
