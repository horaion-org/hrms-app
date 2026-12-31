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
	},
} satisfies Meta<typeof FullDaysNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Two full days that cannot be applied for. */
export const Blocked: Story = {};

/** No chosen day is full: nothing shows. */
export const NoneFull: Story = { args: { days: [] } };
