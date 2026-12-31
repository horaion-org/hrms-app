import type { ReactElement } from "react";
import { I18nextProvider } from "react-i18next";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { authTestI18n } from "@/features/auth/testingI18n";
import { dayOverHeadcountLimitFixture } from "@/features/leave/fixtures";
import { FullDaysNotice } from "./FullDaysNotice";

const meta = {
	title: "Features/Leave/LeaveRequestDialog/FullDaysNotice",
	component: FullDaysNotice,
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
		days: [
			dayOverHeadcountLimitFixture({ date: "2027-02-13" }),
			dayOverHeadcountLimitFixture({ date: "2027-02-14" }),
		],
		outcome: "REFUSED",
	},
} satisfies Meta<typeof FullDaysNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Two full days that cannot be applied for. */
export const Blocked: Story = {};

/** Two full days that can still be applied for. */
export const Warned: Story = { args: { outcome: "WARNED" } };

/** Two full days of leave applied for or recorded for someone else. */
export const ForSomeoneElse: Story = { args: { outcome: "FOR_SOMEONE_ELSE" } };

/** The company allows no leave that day. */
export const NoLeaveAllowed: Story = {
	args: {
		days: [
			dayOverHeadcountLimitFixture({
				date: "2026-12-31",
				peopleOnLeave: 0,
				maxPeopleOnLeave: 0,
				appliesTo: { kind: "WHOLE_COMPANY", names: [] },
			}),
		],
	},
};

/** No chosen day is full: nothing shows. */
export const NoneFull: Story = { args: { days: [] } };
