import type { Meta, StoryObj } from "@storybook/react-vite";
import { withMemoryRouter } from "@/components/utils/MemoryRouterHarness";
import { AdvisoryItem } from "@/features/advisories/AdvisoryItem";
import {
	DISCREPANCY_ADVISORY as discrepancy,
	OLDER_FINDING_ADVISORY as awareness,
	UPCOMING_ADVISORY as upcoming,
} from "@/features/advisories/fixtures";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryItem",
	component: AdvisoryItem,
	decorators: [withMemoryRouter],
	parameters: { layout: "padded" },
	args: { advisory: discrepancy },
} satisfies Meta<typeof AdvisoryItem>;

export default meta;
type Story = StoryObj<typeof meta>;

/** High priority, new, with a date to act by, both figures, the rule it differs from, an action and a source. */
export const NewDiscrepancy: Story = {};

/** Outside the company's rules; no action, the source alone behind Details. */
export const UpcomingChange: Story = { args: { advisory: upcoming } };

/** Saved before headlines, so it shows its message; no action and no source: no Details at all. */
export const ForYourAwareness: Story = { args: { advisory: awareness } };

/** The source is an official guideline, so its figure is called guidance, not law. */
export const Guidance: Story = {
	args: {
		advisory: {
			...discrepancy,
			regulation: {
				...discrepancy.regulation!,
				legalWeight: "OFFICIAL_GUIDELINE",
			},
		},
	},
};

/** Its regulation is only proposed, which a small tag says. */
export const Proposed: Story = {
	args: {
		advisory: {
			...discrepancy,
			regulation: { ...discrepancy.regulation!, status: "PROPOSED" },
		},
	},
};

/** No company rule covers it yet, with a link to the work policy where one is added. */
export const NoRuleYet: Story = {
	args: {
		advisory: {
			...discrepancy,
			relatedRules: [],
			missingRuleType: "REST_BETWEEN_SHIFTS",
		},
	},
};
