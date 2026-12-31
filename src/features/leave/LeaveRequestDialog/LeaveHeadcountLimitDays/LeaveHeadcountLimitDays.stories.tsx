import type { ReactElement } from "react";
import { I18nextProvider } from "react-i18next";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { authTestI18n } from "@/features/auth/testingI18n";
import { requestHeadcountLimitDayFixture } from "@/features/leave/fixtures";
import { LeaveHeadcountLimitDays } from "./LeaveHeadcountLimitDays";

const fits = requestHeadcountLimitDayFixture({
	date: "2027-02-12",
	peopleOnLeave: 1,
	over: false,
});
const saturday = requestHeadcountLimitDayFixture({ date: "2027-02-13" });
const sunday = requestHeadcountLimitDayFixture({ date: "2027-02-14" });

const meta = {
	title: "Features/Leave/LeaveRequestDialog/LeaveHeadcountLimitDays",
	component: LeaveHeadcountLimitDays,
	decorators: [
		(Story): ReactElement => (
			<I18nextProvider i18n={authTestI18n}>
				<div className="max-w-150 p-6">
					<Story />
				</div>
			</I18nextProvider>
		),
	],
	args: {
		days: [fits, saturday, sunday],
		requestDayCount: 3,
	},
} satisfies Meta<typeof LeaveHeadcountLimitDays>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Two of three days go over one limit. */
export const Over: Story = {};

/** Each day goes over another limit, so both are named. */
export const TwoLimits: Story = {
	args: {
		days: [
			saturday,
			{
				...sunday,
				peopleOnLeave: 6,
				maxPeopleOnLeave: 6,
				appliesTo: { kind: "WHOLE_COMPANY", names: [] },
			},
		],
		requestDayCount: 2,
	},
};

/** Nobody may be off that day, and four already are. */
export const NoLeaveAllowed: Story = {
	args: {
		days: [{ ...saturday, peopleOnLeave: 4, maxPeopleOnLeave: 0 }],
		requestDayCount: 1,
	},
};

/** Every day fits: nothing shows. */
export const EveryDayFits: Story = {
	args: { days: [fits], requestDayCount: 1 },
};
