import type { Meta, StoryObj } from "@storybook/react-vite";
import { BreakLawNote } from "@/features/scheduling/shifts/BreakLawNote";
import "@/common/i18n";

const meta = {
	title: "Features/Scheduling/Shifts/BreakLawNote",
	component: BreakLawNote,
	parameters: { layout: "padded" },
	args: {
		breakLaw: {
			hours: 6,
			sourceUrl:
				"https://www.mom.gov.sg/employment-practices/hours-of-work-overtime-and-rest-days",
		},
		shift: { startTime: "07:00", endTime: "15:00", unpaidBreakMinutes: 0 },
	},
} satisfies Meta<typeof BreakLawNote>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Eight hours with no break, past the law's six. */
export const PastTheLaw: Story = {};

/** The API sends no page for the law: the note names it without a link. */
export const WithoutSource: Story = {
	args: { breakLaw: { hours: 6, sourceUrl: null } },
};
