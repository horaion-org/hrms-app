import type { Meta, StoryObj } from "@storybook/react-vite";
import { AdvisoryComingUpList } from "@/features/advisories/AdvisoryComingUpList";
import {
	DISCREPANCY_ADVISORY,
	UPCOMING_ADVISORY as upcoming,
} from "@/features/advisories/fixtures";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryComingUpList",
	component: AdvisoryComingUpList,
	parameters: { layout: "padded" },
	args: {
		advisories: [
			{
				...upcoming,
				advisoryId: "soon",
				headline: "Public holiday dates for 2027",
				law: "11 dates",
				actBy: "2027-01-01",
			},
			upcoming,
		],
	},
} satisfies Meta<typeof AdvisoryComingUpList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** One change on New Year's Day with its figure, one in July. */
export const TwoChanges: Story = {};

/** A change with no date stated goes last and shows no date. */
export const Undated: Story = {
	args: {
		advisories: [
			{
				...upcoming,
				actBy: null,
				regulation: null,
			},
		],
	},
};

/** Open Details for the action, the source and its quote. */
export const WithDetails: Story = {
	args: {
		advisories: [
			{
				...upcoming,
				suggestedAction: "Budget for the higher rate from July.",
				regulation: {
					...upcoming.regulation!,
					quote: DISCREPANCY_ADVISORY.regulation!.quote,
				},
			},
		],
	},
};

/** Its regulation is only proposed, which a small tag says; the others are announced. */
export const Proposed: Story = {
	args: {
		advisories: [
			{
				...upcoming,
				regulation: { ...upcoming.regulation!, status: "PROPOSED" },
			},
		],
	},
};
