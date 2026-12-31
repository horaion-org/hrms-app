import type { ReactElement } from "react";
import { composeStories } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import dayjs from "dayjs";
import {
	type RenderResult,
	render as renderPlain,
	screen,
	waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { envelope, problemReply, stubApi } from "@/common/testing/stubApi";
import { authTestI18n } from "@/features/auth/testingI18n";
import { rosteredDaysQuery } from "@/features/leave/api";
import { timeOffBalanceFixture } from "@/features/employmentTerms/fixtures";
import {
	dayOverHeadcountLimitFixture,
	LEAVE_DURATION_OPTION_FIXTURES,
	LEAVE_TYPE_FIXTURES,
	leaveTypeFixture,
} from "@/features/leave/fixtures";
import { LeaveApplyForm } from "./LeaveApplyForm";
import * as stories from "./LeaveApplyForm.stories";

/** The dialog reads rostered days through the query cache. */
const render = (ui: ReactElement): RenderResult => {
	const client = new QueryClient();
	return renderPlain(ui, {
		wrapper: ({ children }) => (
			<QueryClientProvider client={client}>{children}</QueryClientProvider>
		),
	});
};

const { ForSomeone } = composeStories(stories);

const MEMBER_ROSTERED_DAYS =
	"GET /api/v1/companies/c-1/member-profiles/m-aisha/leave-requests/rostered-days";
const MEMBER_LEAVE_OPTIONS =
	"GET /api/v1/companies/c-1/member-profiles/m-aisha/leave-requests/leave-options";
const OWN_ROSTERED_DAYS =
	"GET /api/v1/companies/c-1/me/leave-requests/rostered-days";
const OWN_LEAVE_OPTIONS =
	"GET /api/v1/companies/c-1/me/leave-requests/leave-options";
const OWN_FULL_DAYS =
	"GET /api/v1/companies/c-1/me/leave-requests/days-over-headcount-limits";
const MEMBER_FULL_DAYS =
	"GET /api/v1/companies/c-1/member-profiles/m-aisha/leave-requests/days-over-headcount-limits";
const optionsReply = (
	leaveTypes = LEAVE_TYPE_FIXTURES,
	durations = LEAVE_DURATION_OPTION_FIXTURES
): { status: number; body: unknown } => ({
	status: 200,
	body: envelope({ leaveTypes, durations }),
});
const aisha = {
	membershipId: "m-aisha",
	displayName: "Aisha Rahman",
	employeeCode: "EMP-10517",
};

beforeEach(() => {
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
});
afterEach(() => {
	resetApiClient();
	vi.unstubAllGlobals();
});

it("given_recording_when_theRosterCannotBeRead_then_holdsSubmitAndOffersARetry", async () => {
	const user = userEvent.setup();
	stubApi({
		[MEMBER_ROSTERED_DAYS]: problemReply(404, "SOMETHING_ELSE"),
		[MEMBER_LEAVE_OPTIONS]: optionsReply(),
	});
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				recording
				busy={false}
				companyId="c-1"
				employees={{ search: "", onSearch: vi.fn(), options: [aisha] }}
				onClose={vi.fn()}
				onCreate={vi.fn()}
			/>
		</I18nextProvider>
	);

	await user.click(screen.getByRole("button", { name: "Employee" }));
	await user.click(await screen.findByRole("option", { name: /Aisha Rahman/ }));

	expect(
		await screen.findByText(/couldn’t check the roster/)
	).toBeInTheDocument();
	expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
	expect(
		screen.getByRole("button", { name: "Record approved leave" })
	).toBeDisabled();
});

it("given_noPersonChosen_when_theReadersOwnDaysAreCached_then_theyAreNotShown", () => {
	const client = new QueryClient();
	const { queryKey } = rosteredDaysQuery("c-1", {
		start: dayjs().format("YYYY-MM-DD"),
		end: dayjs().format("YYYY-MM-DD"),
	});
	client.setQueryData(queryKey, [{ day: "2026-06-03", minutes: 480 }]);
	renderPlain(
		<QueryClientProvider client={client}>
			<I18nextProvider i18n={authTestI18n}>
				<LeaveApplyForm
					recording
					busy={false}
					companyId="c-1"
					employees={{ search: "", onSearch: vi.fn(), options: [] }}
					onClose={vi.fn()}
					onCreate={vi.fn()}
				/>
			</I18nextProvider>
		</QueryClientProvider>
	);

	expect(screen.queryByText(/rostered on/)).not.toBeInTheDocument();
});

it("given_someoneElse_when_noPersonIsChosen_then_holdsSubmitBack", () => {
	render(<ForSomeone />);

	expect(screen.getByRole("dialog", { name: "Apply leave" })).toBeVisible();
	expect(screen.getByRole("button", { name: "Submit request" })).toBeDisabled();
});

it("given_theCallerThemself_when_submitted_then_appliesWithNoPerson", async () => {
	stubApi({
		[OWN_ROSTERED_DAYS]: { status: 200, body: envelope([]) },
		[OWN_LEAVE_OPTIONS]: optionsReply(),
	});
	const onCreate = vi.fn();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				busy={false}
				companyId="c-1"
				onClose={vi.fn()}
				onCreate={onCreate}
			/>
		</I18nextProvider>
	);

	expect(screen.getByRole("dialog", { name: "Apply for leave" })).toBeVisible();
	expect(
		screen.queryByRole("searchbox", { name: "Search employees" })
	).not.toBeInTheDocument();
	await waitFor(() => {
		expect(
			screen.getByRole("button", { name: "Submit request" })
		).toBeEnabled();
	});
	await userEvent.click(screen.getByRole("button", { name: "Submit request" }));

	expect(onCreate).toHaveBeenCalledOnce();
	expect(onCreate.mock.calls[0]?.[0]).toBeNull();
});

it("given_someoneElse_when_noPersonIsChosenYet_then_theTypeWaitsForThem", () => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				busy={false}
				companyId="c-1"
				employees={{ search: "", onSearch: vi.fn(), options: [aisha] }}
				onClose={vi.fn()}
				onCreate={vi.fn()}
			/>
		</I18nextProvider>
	);

	expect(screen.getByRole("button", { name: "Type" })).toBeDisabled();
	expect(screen.getByText("Choose a person first")).toBeVisible();
});

it("given_aPersonChosen_when_theirTypesArrive_then_onlyThoseAreOffered", async () => {
	const user = userEvent.setup();
	const sick = LEAVE_TYPE_FIXTURES.find((type) => type.code === "SICK")!;
	stubApi({
		[MEMBER_ROSTERED_DAYS]: { status: 200, body: envelope([]) },
		[MEMBER_LEAVE_OPTIONS]: optionsReply([sick]),
	});
	const onCreate = vi.fn();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				busy={false}
				companyId="c-1"
				employees={{ search: "", onSearch: vi.fn(), options: [aisha] }}
				onClose={vi.fn()}
				onCreate={onCreate}
			/>
		</I18nextProvider>
	);

	await user.click(screen.getByRole("button", { name: "Employee" }));
	await user.click(await screen.findByRole("option", { name: /Aisha Rahman/ }));
	await waitFor(() => {
		expect(
			screen.getByRole("button", { name: "Submit request" })
		).toBeEnabled();
	});
	await user.click(screen.getByRole("button", { name: "Submit request" }));

	expect(onCreate).toHaveBeenCalledWith(
		"m-aisha",
		expect.objectContaining({ leaveType: "SICK" })
	);
});

it("given_noTypeAppliesToThePerson_when_opened_then_saysSoAndHoldsSubmit", async () => {
	stubApi({
		[OWN_ROSTERED_DAYS]: { status: 200, body: envelope([]) },
		[OWN_LEAVE_OPTIONS]: optionsReply([]),
	});
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				busy={false}
				companyId="c-1"
				onClose={vi.fn()}
				onCreate={vi.fn()}
			/>
		</I18nextProvider>
	);

	expect(
		await screen.findByText(/No leave types apply to you yet/)
	).toBeVisible();
	expect(screen.getByRole("button", { name: "Submit request" })).toBeDisabled();
});

it("given_theTypesBeingRead_when_opened_then_saysTheyAreLoadingAndHoldsSubmit", () => {
	stubApi({
		[OWN_ROSTERED_DAYS]: { status: 200, body: envelope([]) },
		[OWN_LEAVE_OPTIONS]: optionsReply(),
	});
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				busy={false}
				companyId="c-1"
				onClose={vi.fn()}
				onCreate={vi.fn()}
			/>
		</I18nextProvider>
	);

	const type = screen.getByRole("button", { name: "Type" });
	expect(type).toHaveTextContent("Loading leave types…");
	expect(type).toBeDisabled();
	expect(screen.getByRole("button", { name: "Submit request" })).toBeDisabled();
});

it("given_theTypesFailToLoad_when_retried_then_readsThemAgain", async () => {
	const user = userEvent.setup();
	const calls = stubApi({
		[OWN_ROSTERED_DAYS]: { status: 200, body: envelope([]) },
		[OWN_LEAVE_OPTIONS]: [problemReply(404, "SOMETHING_ELSE"), optionsReply()],
	});
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				busy={false}
				companyId="c-1"
				onClose={vi.fn()}
				onCreate={vi.fn()}
			/>
		</I18nextProvider>
	);

	expect(await screen.findByRole("alert")).toHaveTextContent(
		"We couldn’t load the leave types."
	);
	expect(screen.getByRole("button", { name: "Submit request" })).toBeDisabled();
	await user.click(screen.getByRole("button", { name: "Try again" }));

	expect(
		await screen.findByRole("button", { name: "Submit request" })
	).toBeEnabled();
	expect(
		calls.filter(
			(call) =>
				call.path === "/api/v1/companies/c-1/me/leave-requests/leave-options"
		)
	).toHaveLength(2);
});

/** The caller's own form, today to today, with the given leave types offered. */
const renderOwnForm = (
	leaveTypes = LEAVE_TYPE_FIXTURES,
	refusal?: { fields: { duration: string }; refreshMembers: false }
): ReturnType<typeof vi.fn> => {
	stubApi({
		[OWN_ROSTERED_DAYS]: { status: 200, body: envelope([]) },
		[OWN_LEAVE_OPTIONS]: optionsReply(leaveTypes),
	});
	const onCreate = vi.fn();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				busy={false}
				companyId="c-1"
				refusal={refusal}
				onClose={vi.fn()}
				onCreate={onCreate}
			/>
		</I18nextProvider>
	);
	return onCreate;
};

const choosePortion = async (name: RegExp | string): Promise<void> => {
	await userEvent.click(
		await screen.findByRole("button", { name: "How much of the day" })
	);
	await userEvent.click(await screen.findByRole("option", { name }));
};

const submit = async (): Promise<void> => {
	await waitFor(() => {
		expect(
			screen.getByRole("button", { name: "Submit request" })
		).toBeEnabled();
	});
	await userEvent.click(screen.getByRole("button", { name: "Submit request" }));
};

it("given_oneDate_when_opened_then_offersTheFullDayDurationsAndCustom", async () => {
	const onCreate = renderOwnForm();

	const portion = await screen.findByRole("button", {
		name: "How much of the day",
	});
	expect(portion).toHaveTextContent("Full day");
	await submit();

	expect(onCreate.mock.calls[0]?.[1]).not.toHaveProperty("leaveDurationId");
	expect(onCreate.mock.calls[0]?.[1]).not.toHaveProperty("startTime");
	await userEvent.click(portion);
	expect(
		screen.getAllByRole("option").map((option) => option.textContent)
	).toEqual([
		"Full day",
		"Morning · 09:00–13:00 · 4 h",
		"Night · 22:00–02:00 next day · 4 h",
		"Three quarters · 09:00–15:00 · 6 h · no shift that day",
		"Custom",
	]);
});

it("given_aDurationChosen_when_submitted_then_sendsItsIdAlone", async () => {
	const onCreate = renderOwnForm();

	await choosePortion(/^Morning/);
	await submit();

	expect(onCreate).toHaveBeenCalledWith(
		null,
		expect.objectContaining({
			leaveType: "ANNUAL",
			leaveDurationId: "ld-morning",
		})
	);
	expect(onCreate.mock.calls[0]?.[1]).not.toHaveProperty("startTime");
});

it("given_customChosen_when_bothTimesArePicked_then_showsTheLengthAndSendsThem", async () => {
	const user = userEvent.setup();
	const onCreate = renderOwnForm();

	await choosePortion("Custom");
	expect(screen.getByRole("button", { name: "Submit request" })).toBeDisabled();
	await user.click(screen.getByRole("button", { name: "Start" }));
	await user.click(screen.getByRole("option", { name: "10:00" }));
	await user.click(screen.getByRole("button", { name: "End" }));
	await user.click(screen.getByRole("option", { name: "12:30" }));

	expect(screen.getByText("2 h 30 min")).toBeVisible();
	await submit();
	expect(onCreate).toHaveBeenCalledWith(
		null,
		expect.objectContaining({ startTime: "10:00", endTime: "12:30" })
	);
	expect(onCreate.mock.calls[0]?.[1]).not.toHaveProperty("leaveDurationId");
});

it("given_customChosen_when_bothTimesAreTheSame_then_saysWhySubmitWaits", async () => {
	const user = userEvent.setup();
	renderOwnForm();

	await choosePortion("Custom");
	await user.click(screen.getByRole("button", { name: "Start" }));
	await user.click(screen.getByRole("option", { name: "10:00" }));
	await user.click(screen.getByRole("button", { name: "End" }));
	await user.click(screen.getByRole("option", { name: "10:00" }));

	expect(screen.getByText("The end must differ from the start.")).toBeVisible();
	expect(screen.getByRole("button", { name: "Submit request" })).toBeDisabled();
});

it("given_aTypeTakenInFullDaysOnly_when_chosen_then_doesNotAskHowMuchOfTheDay", async () => {
	const sick = LEAVE_TYPE_FIXTURES.find((type) => type.code === "SICK")!;
	renderOwnForm([{ ...sick, allowsPartDays: false }]);

	await waitFor(() => {
		expect(screen.getByRole("button", { name: "Type" })).toHaveTextContent(
			"Sick leave"
		);
	});
	expect(
		screen.queryByRole("button", { name: "How much of the day" })
	).not.toBeInTheDocument();
});

it("given_severalDays_when_chosen_then_takesFullDaysAndSaysSo", async () => {
	const user = userEvent.setup();
	const onCreate = renderOwnForm();
	await choosePortion(/^Morning/);

	await user.click(screen.getByRole("button", { name: /^Leave dates:/ }));
	const month = dayjs().startOf("month");
	await user.click(
		screen.getByRole("gridcell", {
			name: new RegExp(month.date(10).format("D MMMM YYYY")),
		})
	);
	await user.click(
		screen.getByRole("gridcell", {
			name: new RegExp(month.date(12).format("D MMMM YYYY")),
		})
	);

	expect(
		screen.queryByRole("button", { name: "How much of the day" })
	).not.toBeInTheDocument();
	expect(
		screen.getByText("Leave over several days is taken in full days.")
	).toBeVisible();
	await submit();
	expect(onCreate.mock.calls[0]?.[1]).not.toHaveProperty("leaveDurationId");
});

it("given_aRefusedPartOfTheDay_when_shown_then_itLandsOnHowMuchOfTheDay", async () => {
	renderOwnForm(LEAVE_TYPE_FIXTURES, {
		fields: { duration: "That duration no longer applies; choose another." },
		refreshMembers: false,
	});

	expect(
		await screen.findByText("That duration no longer applies; choose another.")
	).toBeVisible();
});

it("given_aDurationChosen_when_theRosterIsRead_then_itAsksWithTheDurationsTimes", async () => {
	const calls = stubApi({
		[OWN_ROSTERED_DAYS]: { status: 200, body: envelope([]) },
		[OWN_LEAVE_OPTIONS]: optionsReply(),
	});
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				busy={false}
				companyId="c-1"
				onClose={vi.fn()}
				onCreate={vi.fn()}
			/>
		</I18nextProvider>
	);

	await choosePortion(/^Morning/);

	await waitFor(() => {
		expect(
			calls.some(
				(call) =>
					call.path ===
						"/api/v1/companies/c-1/me/leave-requests/rostered-days" &&
					new URLSearchParams(call.search).get("startTime") === "09:00" &&
					new URLSearchParams(call.search).get("endTime") === "13:00"
			)
		).toBe(true);
	});
});

it("given_aDurationWithNoShiftThatDay_when_theRosterIsRead_then_itSendsTheChoiceWithTheTimes", async () => {
	const calls = stubApi({
		[OWN_ROSTERED_DAYS]: { status: 200, body: envelope([]) },
		[OWN_LEAVE_OPTIONS]: optionsReply(),
	});
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				busy={false}
				companyId="c-1"
				onClose={vi.fn()}
				onCreate={vi.fn()}
			/>
		</I18nextProvider>
	);

	await choosePortion(/^Three quarters/);

	await waitFor(() => {
		expect(
			calls.some((call) => {
				const search = new URLSearchParams(call.search);
				return (
					call.path ===
						"/api/v1/companies/c-1/me/leave-requests/rostered-days" &&
					search.get("startTime") === "09:00" &&
					search.get("endTime") === "15:00" &&
					search.get("allowsShiftSameDay") === "false"
				);
			})
		).toBe(true);
	});
});

it("given_offInLieu_when_chosen_then_balanceShown", async () => {
	stubApi({
		[OWN_ROSTERED_DAYS]: { status: 200, body: envelope([]) },
		[OWN_LEAVE_OPTIONS]: optionsReply([
			leaveTypeFixture({
				code: "OFF_IN_LIEU",
				name: "Off in lieu",
				grantKind: "EARNED",
			}),
		]),
		"GET /api/v1/companies/c-1/me/time-off-balance": {
			status: 200,
			body: envelope(timeOffBalanceFixture()),
		},
	});
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				busy={false}
				companyId="c-1"
				onClose={vi.fn()}
				onCreate={vi.fn()}
			/>
		</I18nextProvider>
	);

	expect(
		await screen.findByText("4 h of time off earned to take as Off in lieu.")
	).toBeInTheDocument();
});

it("given_annualLeave_when_chosen_then_noBalance", async () => {
	const calls = stubApi({
		[OWN_ROSTERED_DAYS]: { status: 200, body: envelope([]) },
		[OWN_LEAVE_OPTIONS]: optionsReply(),
	});
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				busy={false}
				companyId="c-1"
				onClose={vi.fn()}
				onCreate={vi.fn()}
			/>
		</I18nextProvider>
	);

	await waitFor(() => {
		expect(
			screen.getByRole("button", { name: "Submit request" })
		).toBeEnabled();
	});
	expect(screen.queryByText(/of time off earned/)).toBeNull();
	expect(calls.some((call) => call.path.endsWith("/time-off-balance"))).toBe(
		false
	);
});

it("given_recording_when_submittedWithoutARemark_then_saysToEnterOneUnderTheField", async () => {
	const user = userEvent.setup();
	stubApi({
		[MEMBER_ROSTERED_DAYS]: { status: 200, body: envelope([]) },
		[MEMBER_LEAVE_OPTIONS]: optionsReply(),
	});
	const onCreate = vi.fn();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				recording
				busy={false}
				companyId="c-1"
				employees={{ search: "", onSearch: vi.fn(), options: [aisha] }}
				onClose={vi.fn()}
				onCreate={onCreate}
			/>
		</I18nextProvider>
	);
	await user.click(screen.getByRole("button", { name: "Employee" }));
	await user.click(await screen.findByRole("option", { name: /Aisha Rahman/ }));
	const record = screen.getByRole("button", { name: "Record approved leave" });
	await waitFor(() => {
		expect(record).toBeEnabled();
	});
	const remark = screen.getByRole("textbox", { name: "Remark" });
	expect(remark.closest("form")).toHaveAttribute("novalidate");

	await user.click(record);

	expect(onCreate).not.toHaveBeenCalled();
	expect(remark).toHaveAccessibleDescription(
		"Enter a remark that says why this leave is recorded. The employee will see it."
	);
});

const TODAY = dayjs().format("YYYY-MM-DD");
/** A date's cell in the calendar, by the start of its accessible name. */
const dayCell = (date: dayjs.Dayjs): HTMLElement =>
	screen.getByRole("gridcell", {
		name: new RegExp(`^\\w+, ${date.format("D MMMM YYYY")}`),
	});
/** Two days of this month other than today, the first at least two before the second, so a range spans what is between. */
const earlier = dayjs().date(dayjs().date() > 15 ? 3 : 20);
const between = earlier.add(1, "day");
const later = earlier.add(2, "day");

/** The own form, its roster clear, with `fullDays` as the API answers them. */
const openOwnForm = async (
	fullDays: ReturnType<typeof envelope> | null,
	onCreate = vi.fn()
): Promise<ReturnType<typeof stubApi>> => {
	const calls = stubApi({
		[OWN_ROSTERED_DAYS]: { status: 200, body: envelope([]) },
		[OWN_LEAVE_OPTIONS]: optionsReply(),
		[OWN_FULL_DAYS]:
			fullDays === null
				? problemReply(400, "BROKEN")
				: { status: 200, body: fullDays },
	});
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveApplyForm
				busy={false}
				companyId="c-1"
				onClose={vi.fn()}
				onCreate={onCreate}
			/>
		</I18nextProvider>
	);
	await waitFor(() => {
		expect(
			calls.filter((call) => call.path.endsWith("/days-over-headcount-limits"))
		).not.toHaveLength(0);
	});
	return calls;
};
const pickDates = async (
	user: ReturnType<typeof userEvent.setup>,
	...dates: Array<dayjs.Dayjs>
): Promise<void> => {
	await user.click(screen.getByRole("button", { name: /^Leave dates:/ }));
	for (const date of dates) await user.click(dayCell(date));
};
const submitButton = (): HTMLElement =>
	screen.getByRole("button", { name: "Submit request" });

it("given_aBlockedDay_when_theCalendarOpens_then_itReadsFullAndCannotBePicked", async () => {
	const user = userEvent.setup();
	await openOwnForm(
		envelope({
			days: [
				dayOverHeadcountLimitFixture({ date: between.format("YYYY-MM-DD") }),
			],
		})
	);

	await user.click(screen.getByRole("button", { name: /^Leave dates:/ }));

	await waitFor(() => {
		expect(dayCell(between)).toHaveAccessibleName(/, Full$/);
	});
	expect(dayCell(between)).toHaveAttribute("aria-disabled", "true");
	expect(dayCell(earlier)).not.toHaveAccessibleName(/Full/);
});

it("given_aRangeAcrossABlockedDay_when_chosen_then_saysWhichAndHoldsSubmit", async () => {
	const user = userEvent.setup();
	await openOwnForm(
		envelope({
			days: [
				dayOverHeadcountLimitFixture({ date: between.format("YYYY-MM-DD") }),
			],
		})
	);

	await pickDates(user, earlier, later);

	expect(await screen.findByRole("alert")).toHaveTextContent(
		/^Full for Bell Attendant \(2 of 2\): .*\. Pick other days\.$/
	);
	expect(submitButton()).toBeDisabled();
});

it("given_todayIsBlocked_when_opened_then_saysSoUntilAnotherDayIsPicked", async () => {
	const user = userEvent.setup();
	await openOwnForm(
		envelope({ days: [dayOverHeadcountLimitFixture({ date: TODAY })] })
	);
	expect(await screen.findByText(/Pick other days/)).toBeVisible();

	await pickDates(user, earlier, earlier);

	expect(screen.queryByText(/Pick other days/)).toBeNull();
	expect(submitButton()).toBeEnabled();
});

it("given_theFullDaysCannotBeRead_when_opened_then_nothingIsHeldBack", async () => {
	await openOwnForm(null);
	await waitFor(() => {
		expect(submitButton()).toBeEnabled();
	});
	expect(screen.queryByRole("alert")).toBeNull();
});

it("given_anotherLeaveType_when_chosen_then_itsFullDaysAreAskedFor", async () => {
	const user = userEvent.setup();
	const calls = await openOwnForm(envelope({ days: [] }));

	await user.click(screen.getByRole("button", { name: "Type" }));
	await user.click(await screen.findByRole("option", { name: /Sick/ }));

	await waitFor(() => {
		expect(
			calls
				.filter((call) => call.path.endsWith("/days-over-headcount-limits"))
				.map((call) => new URLSearchParams(call.search).get("leaveType"))
		).toEqual(["ANNUAL", "SICK"]);
	});
});

it.each(["ALLOW_WITH_WARNING", "UNKNOWN"] as const)(
	"given_aFullDayWithAction%s_when_chosen_then_warnsAndCanBeSent",
	async (action) => {
		const user = userEvent.setup();
		const onCreate = vi.fn();
		const date = between.format("YYYY-MM-DD");
		await openOwnForm(
			envelope({ days: [dayOverHeadcountLimitFixture({ date, action })] }),
			onCreate
		);

		await pickDates(user, between, between);

		expect(
			await screen.findByText(
				/^Full for Bell Attendant .* You can still apply\. Your manager must approve\.$/
			)
		).toBeVisible();
		await user.click(submitButton());
		expect(onCreate).toHaveBeenCalledWith(
			null,
			expect.objectContaining({ startDate: date, endDate: date })
		);
	}
);

it("given_aBlockedAndAWarnedDay_when_bothChosen_then_saysOnlyWhatHoldsSubmit", async () => {
	const user = userEvent.setup();
	await openOwnForm(
		envelope({
			days: [
				dayOverHeadcountLimitFixture({ date: between.format("YYYY-MM-DD") }),
				dayOverHeadcountLimitFixture({
					date: later.format("YYYY-MM-DD"),
					action: "ALLOW_WITH_WARNING",
				}),
			],
		})
	);

	await pickDates(user, earlier, later);

	expect(await screen.findByText(/Pick other days/)).toBeVisible();
	expect(screen.queryByText(/You can still apply/)).toBeNull();
	expect(submitButton()).toBeDisabled();
});

it.each([
	[false, "Submit request"],
	[true, "Record approved leave"],
])(
	"given_someoneElsesBlockedDay_when_recordingIs%s_then_itOnlyWarns",
	async (recording, submitLabel) => {
		const user = userEvent.setup();
		const date = between.format("YYYY-MM-DD");
		stubApi({
			[MEMBER_ROSTERED_DAYS]: { status: 200, body: envelope([]) },
			[MEMBER_LEAVE_OPTIONS]: optionsReply(),
			[MEMBER_FULL_DAYS]: {
				status: 200,
				body: envelope({ days: [dayOverHeadcountLimitFixture({ date })] }),
			},
		});
		render(
			<I18nextProvider i18n={authTestI18n}>
				<LeaveApplyForm
					busy={false}
					companyId="c-1"
					employees={{ search: "", onSearch: vi.fn(), options: [aisha] }}
					recording={recording}
					onClose={vi.fn()}
					onCreate={vi.fn()}
				/>
			</I18nextProvider>
		);
		await user.click(screen.getByRole("button", { name: "Employee" }));
		await user.click(
			await screen.findByRole("option", { name: /Aisha Rahman/ })
		);

		await pickDates(user, between, between);

		expect(await screen.findByText(/^Full for Bell Attendant/)).toBeVisible();
		expect(screen.queryByText(/Your manager must approve/)).toBeNull();
		await waitFor(() => {
			expect(screen.getByRole("button", { name: submitLabel })).toBeEnabled();
		});
	}
);
