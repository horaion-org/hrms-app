import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { withMemoryRouter } from "@/components/utils/MemoryRouterHarness";
import { advisorySectionsOf } from "@/features/advisories/advisoryScreen";
import { AdvisoryList } from "@/features/advisories/AdvisoryList";
import {
	DISCREPANCY_ADVISORY,
	WITH_CARDS_FIXTURE,
} from "@/features/advisories/fixtures";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryList",
	component: AdvisoryList,
	decorators: [withMemoryRouter],
	parameters: { layout: "padded" },
	args: {
		advisories: advisorySectionsOf(WITH_CARDS_FIXTURE).alsoWorthALook,
	},
} satisfies Meta<typeof AdvisoryList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Read only: a discrepancy with its rule, and an older finding. */
export const Reader: Story = {};

/** For people who may decide: each card offers Not applicable to us and Later. */
export const CanDecide: Story = {
	args: { decide: { onDecide: fn(), pending: false } },
};

/** Seven findings: five show, the rest behind Show all. */
export const Long: Story = {
	args: {
		advisories: Array.from({ length: 7 }, (_, index) => ({
			...DISCREPANCY_ADVISORY,
			advisoryId: `adv-${index}`,
		})),
	},
};
