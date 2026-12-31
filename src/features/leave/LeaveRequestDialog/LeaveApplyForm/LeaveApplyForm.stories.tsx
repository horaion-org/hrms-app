import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { I18nextProvider } from "react-i18next";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import dayjs from "dayjs";
import { ISO_DATE_FORMAT } from "@/common/isoDate";
import { authTestI18n } from "@/features/auth/testingI18n";
import { leaveOptionsQuery } from "@/features/leave/api";
import {
	dayOverHeadcountLimitFixture,
	LEAVE_DURATION_OPTION_FIXTURES,
	LEAVE_FIXTURES,
	LEAVE_TYPE_FIXTURES,
} from "@/features/leave/fixtures";
import { fullDaysWindow } from "@/features/leave/fullDays";
import {
	daysOverHeadcountLimitsQuery,
	type DayOverHeadcountLimit,
} from "@/features/leave/leaveHeadcountLimitDays";
import { LeaveApplyForm } from "./LeaveApplyForm";

const COMPANY = "c-1";

/** A cache already holding everyone's leave options (types and durations), so stories need no API. */
const clientWithOptions = (leaveTypes = LEAVE_TYPE_FIXTURES): QueryClient => {
	const client = new QueryClient();
	for (const memberId of [
		undefined,
		...LEAVE_FIXTURES.map((leave) => leave.membershipId),
	]) {
		client.setQueryData(leaveOptionsQuery(COMPANY, memberId).queryKey, {
			leaveTypes,
			durations: LEAVE_DURATION_OPTION_FIXTURES,
		});
	}
	return client;
};

/** A cache in which today is a full day for the caller's annual leave. */
const clientWithTodayFull = (
	action: DayOverHeadcountLimit["action"]
): QueryClient => {
	const client = clientWithOptions();
	const today = dayjs();
	client.setQueryData(
		daysOverHeadcountLimitsQuery(COMPANY, {
			leaveType: "ANNUAL",
			...fullDaysWindow(today),
		}).queryKey,
		[
			dayOverHeadcountLimitFixture({
				date: today.format(ISO_DATE_FORMAT),
				action,
			}),
		]
	);
	return client;
};

const meta = {
	title: "Features/Leave/LeaveRequestDialog/LeaveApplyForm",
	component: LeaveApplyForm,
	decorators: [
		(Story): ReactElement => (
			<QueryClientProvider client={clientWithOptions()}>
				<I18nextProvider i18n={authTestI18n}>
					<Story />
				</I18nextProvider>
			</QueryClientProvider>
		),
	],
	args: {
		companyId: COMPANY,
		busy: false,
		employees: {
			search: "",
			onSearch: fn(),
			options: LEAVE_FIXTURES.map(
				({ membershipId, displayName, employeeCode }) => ({
					membershipId,
					displayName,
					employeeCode,
				})
			),
		},
		onClose: fn(),
		onCreate: fn(),
	},
} satisfies Meta<typeof LeaveApplyForm>;

export default meta;
type Story = StoryObj<typeof meta>;

/** On a person's behalf: the person is chosen first. */
export const ForSomeone: Story = {};

/** For the caller themself: no person to choose; one date, so it asks how much of the day. */
export const Own: Story = { args: { employees: undefined } };

export const Refused: Story = {
	args: {
		refusal: {
			fields: { endDate: "They already have leave on one of these days." },
			refreshMembers: false,
		},
	},
};

/** No leave type applies to the caller's Department yet. */
export const NoTypesApply: Story = {
	args: { employees: undefined },
	decorators: [
		(Story: () => ReactElement): ReactElement => (
			<QueryClientProvider client={clientWithOptions([])}>
				<Story />
			</QueryClientProvider>
		),
	],
};

/** Today is full and cannot be applied for: Submit waits for other days. */
export const FullDayBlocked: Story = {
	args: { employees: undefined },
	decorators: [
		(Story: () => ReactElement): ReactElement => (
			<QueryClientProvider client={clientWithTodayFull("BLOCK_REQUEST")}>
				<Story />
			</QueryClientProvider>
		),
	],
};

/** Today is full but can still be applied for. */
export const FullDayWarned: Story = {
	args: { employees: undefined },
	decorators: [
		(Story: () => ReactElement): ReactElement => (
			<QueryClientProvider client={clientWithTodayFull("ALLOW_WITH_WARNING")}>
				<Story />
			</QueryClientProvider>
		),
	],
};
