import type { Meta, StoryObj } from "@storybook/react-vite";
import { AdvisorySource } from "@/features/advisories/AdvisorySource";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisorySource",
	component: AdvisorySource,
	parameters: { layout: "padded" },
	args: {
		regulation: {
			title: "Maximum daily hours",
			sourcePublisher: "Ministry of Manpower",
			sourceUrl: "https://www.mom.gov.sg/employment-practices/hours-of-work",
			quote: "An employee shall not work more than 12 hours in any one day.",
			effectiveFrom: null,
			legalWeight: "LAW",
			status: "IN_FORCE",
		},
	},
} satisfies Meta<typeof AdvisorySource>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A link that was not https: the source is named, with no link. */
export const WithoutLink: Story = {
	args: {
		regulation: {
			title: "Maximum daily hours",
			sourcePublisher: "Ministry of Manpower",
			sourceUrl: null,
			quote: null,
			effectiveFrom: null,
			legalWeight: "LAW",
			status: "IN_FORCE",
		},
	},
};
