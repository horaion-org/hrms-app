import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import dayjs from "dayjs";
import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import { resetApiClient } from "@/common/api-client";
import {
	currentUserReply,
	openApp,
	type OpenedApp,
} from "@/common/testing/openApp";
import {
	accessPassReply,
	envelope,
	problemReply,
	stubApi,
	type StubReply,
} from "@/common/testing/stubApi";
import { endSession } from "@/features/auth/session";
import { renderAuthApp } from "@/features/auth/testing";
import { scheduleClearanceDayFixture } from "@/features/scheduling/clearance/fixtures";
import { frozenConstraintsFixture } from "@/features/scheduling/constraints/fixtures";
import {
	emptyFindingsFixture,
	generatedScheduleFixture,
	generationFindingsFixture,
	generationFixture,
	scheduleAssignmentsFixture,
	scheduleFixture,
	schedulingWorkspace,
	twoBranchSchedulingWorkspace,
} from "@/features/scheduling/schedules/fixtures";
import {
	editedAssignmentFixture,
	rosterChangeFixture,
	rosterChangePreviewFixture,
	rosterCheckFixture,
} from "@/features/scheduling/rosterChanges/fixtures";
import { rulesCheckFixture } from "@/features/scheduling/rulesCheck/fixtures";
import { issueRowsText } from "@/features/scheduling/roster/testing";
import { confirmOnceChecked } from "@/features/scheduling/rulesCheck/testing";
import type { ScheduleAssignment } from "@/features/scheduling/schedules/api";
import {
	monthWeekFixture,
	scheduleMonthFixture,
} from "@/features/scheduling/months/fixtures";
import {
	officerWeek,
	partTimerWeek,
	rosterHours,
} from "@/features/scheduling/hours/fixtures";
import { frozenShiftsFixture } from "@/features/scheduling/shifts/fixtures";

/** Wednesday of the fixtures' week in their Singapore branch: the week has not passed (API ADR-0091). */
const IN_THE_FIXTURE_WEEK = new Date("2026-10-14T09:00:00+08:00");
/** The first minute of the Monday after the fixtures' week in their branch: the week has passed. */
const AFTER_THE_FIXTURE_WEEK = new Date("2026-10-19T00:00:00+08:00");

// The router splits each page's code out; loading it once here keeps that
// first load out of the first test's time.
beforeAll(async () => {
	await import("@/pages/ScheduleDetail");
});
let app: OpenedApp | undefined;
beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"], now: IN_THE_FIXTURE_WEEK });
});
afterEach(() => {
	app?.disconnect();
	app?.queryClient.clear();
	app = undefined;
	endSession("expired");
	resetApiClient();
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	localStorage.clear();
});

/** The schedule's own routes, at its department: its roster, deletion and regeneration. */
const SCHEDULE =
	"/api/v1/companies/c-1/branches/b-1/departments/d-1/schedules/s-1";
/** The schedule itself, read by its id alone. */
const SCHEDULE_READ = "/api/v1/companies/c-1/schedules/s-1";
const ASSIGNMENTS = `${SCHEDULE}/assignments`;
const HOURS = `${SCHEDULE}/hours`;
/** Whether the schedule's week already has its published roster, asked at its department. */
const PUBLISHED_WEEK =
	"/api/v1/companies/c-1/branches/b-1/departments/d-1/schedules/published-week";
const ROSTER_URL = "/scheduling/s-1";
/** Front Office's October, where schedule s-1's week falls: generating again posts the month here. */
const OCTOBER_MONTH = "/api/v1/companies/c-1/schedule-months/2026-10";
const OCTOBER_GENERATION = `${OCTOBER_MONTH}/generation`;

type Routes = Parameters<typeof stubApi>[0];
type Calls = ReturnType<typeof stubApi>;

/** Signed in to company c-1 holding `permissions` company-wide. */
const signedIn = (permissions = ["schedule:read"]): Routes => ({
	"POST /api/v1/public/sessions/refreshes": accessPassReply(),
	"GET /api/v1/me": currentUserReply(),
	"GET /api/v1/me/workspace": {
		status: 200,
		body: envelope(schedulingWorkspace(permissions)),
	},
});

const ok = (data: unknown): StubReply => ({
	status: 200,
	body: envelope(data),
});

const openRoster = async (
	routes: Routes,
	entry = ROSTER_URL
): Promise<Calls> => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	const calls = stubApi(routes);
	app = await openApp(entry);
	renderAuthApp(app);
	return calls;
};

/** October as the month read answers it: this roster's week, in `state`, the one week a run covers. */
const octoberRead = (
	state: "TO_REVIEW" | "FAILED" | "REJECTED" = "TO_REVIEW",
	handChangedDays = 0
): Routes => ({
	[`GET ${OCTOBER_MONTH}`]: ok(
		scheduleMonthFixture({
			month: "2026-10",
			departmentName: "Front Office",
			weeks: [
				monthWeekFixture({
					periodStart: "2026-10-12",
					periodEnd: "2026-10-18",
					state,
					scheduleId: "s-1",
					handChangedDays,
					includedInMonthGeneration: true,
				}),
			],
		})
	),
});

/** What the month route answers once October's one covered week started again. */
const octoberStarted = (): StubReply =>
	ok({
		month: "2026-10",
		departmentId: "d-1",
		weeks: [
			{
				periodStart: "2026-10-12",
				scheduleId: "s-1",
				outcome: "STARTED",
				reason: null,
			},
		],
	});

const postsOf = (calls: Calls, path: string): Calls =>
	calls.filter((call) => call.method === "POST" && call.path === path);

const readsOf = (calls: Calls, path: string): Calls =>
	calls.filter((call) => call.method === "GET" && call.path === path);

/** The header's "More actions" menu of schedule s-1. */
const MENU = "More actions for Front Office - Week 42";

type User = ReturnType<typeof userEvent.setup>;

/** Opens the header's "More actions" menu and names what it offers. */
const menuItemsOf = async (user: User): Promise<Array<string | null>> => {
	await user.click(await screen.findByRole("button", { name: MENU }));
	return screen.getAllByRole("menuitem").map((item) => item.textContent);
};

/** Opens the header's "More actions" menu and chooses `item`. */
const chooseFromMenu = async (user: User, item: string): Promise<void> => {
	await user.click(await screen.findByRole("button", { name: MENU }));
	await user.click(screen.getByRole("menuitem", { name: item }));
};

it("opens an older link that also names the department, reading the schedule by its id", async () => {
	const calls = await openRoster(
		{
			...signedIn(),
			[`GET ${SCHEDULE_READ}`]: ok(scheduleFixture()),
		},
		"/scheduling/s-1?branchId=b-1&departmentId=d-1"
	);

	expect(await screen.findByRole("note")).toHaveTextContent(
		"This schedule is still a draft, so it has no roster yet."
	);
	expect(readsOf(calls, SCHEDULE_READ)).toHaveLength(1);
	expect(readsOf(calls, SCHEDULE)).toHaveLength(0);
	expect(
		screen.getByRole("link", { name: "Back to the roster" })
	).toHaveAttribute(
		"href",
		"/scheduling/department?department=d-1&from=2026-10-12"
	);
});

it("shows a generated schedule's header, figures and roster from the API", async () => {
	const calls = await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});

	expect(
		await screen.findByRole("row", { name: /Aisha Rahman/ })
	).toBeInTheDocument();
	expect(
		screen.getByRole("heading", { level: 1, name: "Front Office Schedule" })
	).toBeInTheDocument();
	expect(screen.getByText("To review")).toBeInTheDocument();
	expect(screen.getByText("Times in Asia/Singapore")).toBeInTheDocument();
	expect(screen.queryByText(/Requested by/)).toBeNull();
	expect(
		screen.getByText(
			"3 people · 15 shifts · 3 days off · 2 days on leave · 94 h"
		)
	).toBeInTheDocument();
	expect(screen.queryByRole("region", { name: "Conflicts" })).toBeNull();
	// The one note a generated roster carries: it is not final yet.
	expect(screen.getByRole("note")).toHaveTextContent(
		"Not published. Staff can’t see this week."
	);

	const roster = screen.getByRole("table", { name: "Roster" });
	expect(within(roster).getAllByRole("row")).toHaveLength(4);
	const ben = within(roster).getByRole("row", { name: /Ben Ong/ });
	expect(within(ben).getAllByText("LEAVE")).toHaveLength(2);
	await userEvent.click(screen.getByRole("button", { name: "Legend" }));
	expect(await screen.findByRole("list", { name: "Legend" })).toHaveTextContent(
		"Day offRest dayAbsentOn LeaveFront Desk AMLunch RushSwing Shift"
	);
	expect(readsOf(calls, ASSIGNMENTS)).toHaveLength(1);
});

it("shows the roster's hours by person under the grid, with the total", async () => {
	await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`GET ${HOURS}`]: ok(rosterHours([officerWeek(), partTimerWeek()])),
	});

	const hours = await screen.findByRole("table", { name: "Hours" });
	const aisha = within(hours).getByRole("row", { name: /Aisha Rahman/ });
	expect(within(aisha).getAllByText("28 h")[0]).toHaveClass("text-warning-900");
	expect(within(hours).getByRole("row", { name: /Total/ })).toHaveTextContent(
		"64 h"
	);
});

it("shows no hours for a rejected roster, which no longer counts", async () => {
	const calls = await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "REJECTED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});

	expect(
		await screen.findByRole("table", { name: "Roster" })
	).toBeInTheDocument();
	expect(screen.queryByRole("heading", { name: "Hours" })).toBeNull();
	expect(readsOf(calls, HOURS)).toHaveLength(0);
});

it("links a schedule to its setup in the wizard", async () => {
	await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});

	await chooseFromMenu(userEvent.setup(), "View setup");

	await waitFor(() => {
		expect(app?.router.state.location.pathname).toBe("/scheduling/new");
	});
	expect(app?.router.state.location.search).toEqual({
		step: "setup",
		scheduleId: "s-1",
		departmentId: "d-1",
	});
});

it("tells who requested and finished the run in the menu's Details", async () => {
	await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});

	await chooseFromMenu(userEvent.setup(), "Details");

	const panel = screen.getByRole("complementary", { name: "Details" });
	expect(panel).toHaveTextContent(/RequestedJosé · Oct 9, 2026, 6:00/);
	expect(panel).toHaveTextContent(/FinishedOct 9, 2026, 6:02/);
	expect(panel).toHaveTextContent("Time zoneAsia/Singapore");
	expect(app?.router.state.location.search).toEqual({ panel: "details" });
});

it("deletes the schedule from the header's menu and goes back to the overview", async () => {
	const calls = await openRoster({
		...signedIn(["schedule:read", "schedule:delete"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`DELETE ${SCHEDULE}`]: { status: 204 },
		"GET /api/v1/companies/c-1/schedules": ok({
			content: [],
			page: { hasNext: false },
		}),
	});
	const user = userEvent.setup();

	await user.click(
		await screen.findByRole("button", {
			name: "More actions for Front Office - Week 42",
		})
	);
	await user.click(screen.getByRole("menuitem", { name: "Delete" }));
	await user.click(
		within(
			screen.getByRole("dialog", {
				name: /^Delete the Front Office roster for Oct 12\s?–\s?18, 2026\?$/,
			})
		).getByRole("button", { name: "Delete these days" })
	);

	// Deleting returns to the department timeline from the schedule's week, not the overview.
	await waitFor(() => {
		expect(app?.router.state.location.href).toBe(
			"/scheduling/department?department=d-1&from=2026-10-12"
		);
	});
	expect(
		calls.filter((call) => call.method === "DELETE" && call.path === SCHEDULE)
	).toHaveLength(1);
});

it("says a passed week is final and offers no regeneration, even to someone who may generate", async () => {
	vi.setSystemTime(AFTER_THE_FIXTURE_WEEK);
	await openRoster({
		...signedIn(["schedule:read", "schedule:generate"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "REJECTED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		...octoberRead("REJECTED"),
	});
	const user = userEvent.setup();

	expect(
		await screen.findByText(
			"This week has passed. Its rules and roster are final; change its days by hand if needed."
		)
	).toBeInTheDocument();
	expect(await menuItemsOf(user)).not.toContain("Regenerate this week");
	expect(
		screen.queryByRole("button", { name: "Regenerate this week" })
	).toBeNull();
});

it("says the rules changed since the roster was generated when the month read says so", async () => {
	await openRoster({
		...signedIn(["schedule:read", "schedule:generate"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`GET ${OCTOBER_MONTH}`]: ok(
			scheduleMonthFixture({
				month: "2026-10",
				departmentName: "Front Office",
				weeks: [
					monthWeekFixture({
						periodStart: "2026-10-12",
						periodEnd: "2026-10-18",
						state: "TO_REVIEW",
						scheduleId: "s-1",
						includedInMonthGeneration: true,
						rulesChanged: true,
					}),
				],
			})
		),
	});

	expect(
		await screen.findByText(
			"Rules changed since this roster was generated. Regenerate to apply them."
		)
	).toBeInTheDocument();
});

it("says generating again failed and still shows the earlier roster when a regeneration failed", async () => {
	await openRoster({
		...signedIn(["schedule:read", "schedule:generate"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({
				status: "GENERATED",
				generation: generationFixture({
					runId: "run-2",
					status: "SUCCEEDED",
					engineOutcome: "INFEASIBLE",
				}),
			})
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		...octoberRead(),
	});

	expect(
		await screen.findByText(
			"Generating again failed: No roster could meet every shift and constraint of this schedule. This is the earlier roster: keep working with it or generate again."
		)
	).toBeInTheDocument();
	expect(
		await screen.findByRole("table", { name: "Roster" })
	).toBeInTheDocument();
	expect(
		screen.queryByRole("region", { name: "Why it wasn’t generated" })
	).toBeNull();
});

it.each(["GENERATED", "PUBLISHED", "REJECTED"] as const)(
	"offers only View setup, Details and Export roster, and no primary action, on a %s roster to someone who may only read it",
	async (status) => {
		await openRoster({
			...signedIn(),
			[`GET ${SCHEDULE_READ}`]: ok(generatedScheduleFixture({ status })),
			[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		});
		const user = userEvent.setup();

		expect(await menuItemsOf(user)).toEqual([
			"View setup",
			"Details",
			"Export roster",
		]);
		expect(screen.queryByRole("button", { name: "Publish roster" })).toBeNull();
		expect(
			screen.queryByRole("button", { name: "Regenerate this week" })
		).toBeNull();
	}
);

it.each([
	[
		"GENERATED",
		"Publish roster",
		[
			"Reject",
			"Regenerate this week",
			"View setup",
			"Details",
			"Export roster",
			"Delete",
		],
	],
	[
		"REJECTED",
		"Regenerate this week",
		["View setup", "Details", "Export roster", "Delete"],
	],
	[
		"PUBLISHED",
		undefined,
		["Withdraw publication", "View setup", "Details", "Export roster"],
	],
] as const)(
	"shows a %s roster's one primary action, %s, and the rest in the menu, to someone who may do it all",
	async (status, primary, items) => {
		await openRoster({
			...signedIn([
				"schedule:read",
				"schedule:generate",
				"schedule:publish",
				"schedule:delete",
			]),
			[`GET ${SCHEDULE_READ}`]: ok(generatedScheduleFixture({ status })),
			[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
			...octoberRead(),
		});
		const user = userEvent.setup();

		await screen.findByRole("table", { name: "Roster" });
		const header = screen.getByRole("heading", { level: 1 }).parentElement!
			.parentElement!;
		expect(
			within(header)
				.getAllByRole("button")
				.map(
					(button) => button.textContent || button.getAttribute("aria-label")
				)
		).toEqual(primary ? [primary, MENU] : [MENU]);
		expect(await menuItemsOf(user)).toEqual(items);
	}
);

it("downloads the roster as a spreadsheet from the header's menu", async () => {
	const createObjectUrl = vi.fn(() => "blob:roster");
	// jsdom has no object URLs; a subclass stands in without changing the real URL.
	class DownloadUrl extends URL {
		public static override createObjectURL = createObjectUrl;
		public static override revokeObjectURL = vi.fn();
	}
	vi.stubGlobal("URL", DownloadUrl);
	const calls = await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`GET ${SCHEDULE}/export`]: {
			status: 200,
			body: "xlsx",
			headers: {
				"Content-Disposition":
					'attachment; filename="roster-front-office-2026-10-12.xlsx"',
			},
		},
	});
	const user = userEvent.setup();

	await user.click(
		await screen.findByRole("button", {
			name: "More actions for Front Office - Week 42",
		})
	);
	await user.click(screen.getByRole("menuitem", { name: "Export roster" }));

	await waitFor(() => {
		expect(createObjectUrl).toHaveBeenCalled();
	});
	expect(
		calls
			.find((call) => call.path === `${SCHEDULE}/export`)
			?.headers.get("Accept")
	).toBe("*/*");
	// The app-level success toast (not mounted in page tests) reads this key.
	expect(
		app?.queryClient
			.getMutationCache()
			.getAll()
			.map((mutation) => mutation.options.meta?.successMessage)
	).toContain("scheduling.export.done");
});

it("says when the roster couldn't be downloaded and lets the person try again", async () => {
	await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`GET ${SCHEDULE}/export`]: { status: 500 },
	});
	const user = userEvent.setup();

	await user.click(
		await screen.findByRole("button", {
			name: "More actions for Front Office - Week 42",
		})
	);
	await user.click(screen.getByRole("menuitem", { name: "Export roster" }));

	const dialog = await screen.findByRole("dialog", {
		name: "The roster couldn’t be downloaded",
	});
	expect(
		within(dialog).getByText("Check your connection and try again.")
	).toBeVisible();
	expect(
		within(dialog).getByRole("button", { name: "Try again" })
	).toBeEnabled();
});

it("regenerates this week over its hand changes after a danger confirm, then follows the new run", async () => {
	const calls = await openRoster({
		...signedIn(["schedule:read", "schedule:generate"]),
		[`GET ${SCHEDULE_READ}`]: [
			ok(generatedScheduleFixture({ status: "GENERATED" })),
			ok(generatedScheduleFixture({ status: "GENERATION_REQUESTED" })),
		],
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		...octoberRead("TO_REVIEW", 2),
		[`POST ${OCTOBER_GENERATION}`]: octoberStarted(),
	});
	const user = userEvent.setup();

	await chooseFromMenu(user, "Regenerate this week");
	const dialog = screen.getByRole("dialog", {
		name: "Generate this week again?",
	});
	expect(dialog).toHaveTextContent(
		/The week of Oct 12\s?–\s?18 is worked out again\./
	);
	expect(dialog).toHaveTextContent(
		/Oct 12\s?–\s?18 was changed by hand\. Those changes are replaced once the new roster is ready\./
	);
	const confirm = within(dialog).getByRole("button", {
		name: "Generate again",
	});
	expect(confirm).toHaveClass("bg-error-600");
	await user.click(confirm);

	expect(await screen.findByRole("note")).toHaveTextContent(
		"This schedule is being generated."
	);
	expect(screen.queryByRole("dialog")).toBeNull();
	expect(
		screen.queryByRole("button", { name: "Regenerate this week" })
	).toBeNull();
	const posts = postsOf(calls, OCTOBER_GENERATION);
	expect(posts).toHaveLength(1);
	expect(posts[0]?.search).toBe("departmentId=d-1");
	expect(posts[0]?.body).toEqual({
		includeLeave: true,
		weeks: ["2026-10-12"],
		newWeeks: [],
	});
});

// A week's page regenerates only its own week: the month's other weeks are left as they are.
it("given_aMonthWithAnotherWeek_when_thisWeekIsRegenerated_then_onlyThisWeekIsSent", async () => {
	const calls = await openRoster({
		...signedIn(["schedule:read", "schedule:generate"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`GET ${OCTOBER_MONTH}`]: ok(
			scheduleMonthFixture({
				month: "2026-10",
				departmentName: "Front Office",
				weeks: [
					["2026-10-12", "2026-10-18", "s-1"],
					["2026-10-19", "2026-10-25", "s-2"],
				].map(([periodStart, periodEnd, scheduleId]) =>
					monthWeekFixture({
						periodStart,
						periodEnd,
						scheduleId,
						state: "TO_REVIEW",
						includedInMonthGeneration: true,
					})
				),
			})
		),
		[`POST ${OCTOBER_GENERATION}`]: octoberStarted(),
	});
	const user = userEvent.setup();

	await chooseFromMenu(user, "Regenerate this week");
	await user.click(
		within(
			screen.getByRole("dialog", { name: "Generate this week again?" })
		).getByRole("button", { name: "Generate again" })
	);

	await vi.waitFor(() => {
		expect(postsOf(calls, OCTOBER_GENERATION)).toHaveLength(1);
	});
	expect(postsOf(calls, OCTOBER_GENERATION)[0]?.body).toMatchObject({
		weeks: ["2026-10-12"],
	});
});

/** A run's roster in which only Ben and Chen are rostered: Aisha's rows are gone. */
const rosterWithoutAisha = (): ReturnType<typeof scheduleAssignmentsFixture> =>
	scheduleAssignmentsFixture().filter(
		(row) => row.member?.displayName !== "Aisha Rahman"
	);

/** Schedule s-1 with run `runId` in the state `status` implies. */
const scheduleAtRun = (
	status: "GENERATED" | "GENERATION_REQUESTED",
	runId: string
): ReturnType<typeof generatedScheduleFixture> => {
	const schedule = generatedScheduleFixture({ status });
	return { ...schedule, generation: { ...schedule.generation!, runId } };
};

it("shows the new run's roster once the poll reports it finished, without a reload", async () => {
	vi.useFakeTimers({ shouldAdvanceTime: true, now: IN_THE_FIXTURE_WEEK });
	// What the API answers now: the run-1 roster, none while run-2 is open, then run-2's.
	let roster = scheduleAssignmentsFixture();
	const calls = await openRoster({
		...signedIn(["schedule:read", "schedule:generate"]),
		[`GET ${SCHEDULE_READ}`]: [
			ok(scheduleAtRun("GENERATED", "run-1")),
			ok(scheduleAtRun("GENERATION_REQUESTED", "run-2")),
			ok(scheduleAtRun("GENERATED", "run-2")),
		],
		[`GET ${ASSIGNMENTS}`]: () => ok(roster),
		...octoberRead(),
		[`POST ${OCTOBER_GENERATION}`]: octoberStarted(),
	});
	const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

	expect(
		await screen.findByRole("row", { name: /Aisha Rahman/ })
	).toBeInTheDocument();
	await chooseFromMenu(user, "Regenerate this week");
	roster = [];
	await user.click(
		within(screen.getByRole("dialog")).getByRole("button", {
			name: "Generate again",
		})
	);
	expect(await screen.findByRole("note")).toHaveTextContent(
		"This schedule is being generated."
	);

	roster = rosterWithoutAisha();
	await vi.advanceTimersByTimeAsync(15_000);

	expect(
		await screen.findByRole("row", { name: /Ben Ong/ })
	).toBeInTheDocument();
	expect(screen.queryByRole("row", { name: /Aisha Rahman/ })).toBeNull();
	expect(readsOf(calls, SCHEDULE_READ)).toHaveLength(3);
});

it("shows the generating state, not the old roster, while a new run is open", async () => {
	await openRoster({
		...signedIn(["schedule:read", "schedule:generate"]),
		[`GET ${SCHEDULE_READ}`]: [
			ok(scheduleAtRun("GENERATED", "run-1")),
			ok(scheduleAtRun("GENERATION_REQUESTED", "run-2")),
		],
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		...octoberRead(),
		[`POST ${OCTOBER_GENERATION}`]: octoberStarted(),
	});
	const user = userEvent.setup();

	await screen.findByRole("table", { name: "Roster" });
	await chooseFromMenu(user, "Regenerate this week");
	await user.click(
		within(screen.getByRole("dialog")).getByRole("button", {
			name: "Generate again",
		})
	);

	expect(await screen.findByRole("note")).toHaveTextContent(
		"This schedule is being generated."
	);
	expect(screen.queryByRole("table", { name: "Roster" })).toBeNull();
	expect(screen.queryByText(/ shifts · /)).toBeNull();
});

it("offers to generate a failed schedule's month again from its failure panel", async () => {
	const calls = await openRoster({
		...signedIn(["schedule:read", "schedule:generate"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATION_FAILED" })
		),
		...octoberRead("FAILED"),
		[`POST ${OCTOBER_GENERATION}`]: octoberStarted(),
	});
	const user = userEvent.setup();

	const panel = await screen.findByRole("region", {
		name: "Why it wasn’t generated",
	});
	await user.click(
		await within(panel).findByRole("button", { name: "Generate again" })
	);
	const dialog = screen.getByRole("dialog", {
		name: "Generate this week again?",
	});
	expect(dialog).not.toHaveTextContent("changed by hand");
	const confirm = within(dialog).getByRole("button", {
		name: "Generate again",
	});
	expect(confirm).not.toHaveClass("bg-error-600");
	await user.click(confirm);

	await waitFor(() => {
		expect(postsOf(calls, OCTOBER_GENERATION)).toHaveLength(1);
	});
});

it("shows a refused regeneration inside the dialog and keeps it open", async () => {
	await openRoster({
		...signedIn(["schedule:read", "schedule:generate"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		...octoberRead(),
		[`POST ${OCTOBER_GENERATION}`]: problemReply(403, "FORBIDDEN"),
	});
	const user = userEvent.setup();

	await chooseFromMenu(user, "Regenerate this week");
	const dialog = screen.getByRole("dialog", {
		name: "Generate this week again?",
	});
	await user.click(
		within(dialog).getByRole("button", { name: "Generate again" })
	);

	expect(await within(dialog).findByRole("alert")).toHaveTextContent(
		"You don’t have permission to generate this month here."
	);
	expect(screen.getByRole("dialog")).toBeInTheDocument();
});

it.each([
	[
		"without schedule:generate",
		["schedule:read"],
		generatedScheduleFixture({ status: "GENERATED" }),
	],
	[
		"while it is being generated",
		["schedule:read", "schedule:generate"],
		generatedScheduleFixture({ status: "GENERATION_REQUESTED" }),
	],
	[
		"while it is a draft",
		["schedule:read", "schedule:generate"],
		scheduleFixture(),
	],
	[
		"once it is published",
		["schedule:read", "schedule:generate"],
		generatedScheduleFixture({ status: "PUBLISHED" }),
	],
] as const)("offers no regeneration %s", async (_, permissions, schedule) => {
	await openRoster({
		...signedIn([...permissions]),
		[`GET ${SCHEDULE_READ}`]: ok(schedule),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});

	await screen.findByText("Front Office Schedule");
	if (screen.queryByRole("button", { name: MENU }))
		expect(await menuItemsOf(userEvent.setup())).not.toContain(
			"Regenerate this week"
		);
	expect(
		screen.queryByRole("button", { name: "Regenerate this week" })
	).toBeNull();
});

it("publishes a generated roster after a confirm, then says who published it", async () => {
	const calls = await openRoster({
		...signedIn(["schedule:read", "schedule:generate", "schedule:publish"]),
		[`GET ${SCHEDULE_READ}`]: [
			ok(generatedScheduleFixture({ status: "GENERATED" })),
			ok(generatedScheduleFixture({ status: "PUBLISHED" })),
		],
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`POST ${SCHEDULE}/roster-check`]: ok(rulesCheckFixture()),
		[`POST ${SCHEDULE}/approval`]: ok(
			generatedScheduleFixture({ status: "PUBLISHED" })
		),
	});
	const user = userEvent.setup();

	await user.click(
		await screen.findByRole("button", { name: "Publish roster" })
	);
	const dialog = screen.getByRole("dialog", { name: "Publish these days?" });
	expect(dialog).toHaveTextContent(
		"It can’t be regenerated or deleted afterwards"
	);
	await confirmOnceChecked(user, dialog, "Publish roster");

	expect(await screen.findByText("Published")).toBeInTheDocument();
	expect(screen.queryByRole("dialog")).toBeNull();
	expect(screen.queryByRole("button", { name: "Publish roster" })).toBeNull();
	await chooseFromMenu(user, "Details");
	expect(
		screen.getByRole("complementary", { name: "Details" })
	).toHaveTextContent(/PublishedJosé · /);
	const decisions = calls.filter(
		(call) => call.method === "POST" && call.path.startsWith(SCHEDULE)
	);
	// The rules are checked first; every rule holds, so the one decision follows.
	expect(decisions.map((call) => call.path.replace(SCHEDULE, ""))).toEqual([
		"/roster-check",
		"/approval",
	]);
	expect(decisions[1]?.body).toBeUndefined();
});

it("withholds Publish and Regenerate when another schedule is already the week's published roster, and links it", async () => {
	const calls = await openRoster({
		...signedIn(["schedule:read", "schedule:generate", "schedule:publish"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`GET ${PUBLISHED_WEEK}`]: ok({
			periodStart: generatedScheduleFixture().periodStart,
			scheduleId: "s-9",
		}),
	});

	const link = await screen.findByRole("link", {
		name: "Open the published roster",
	});
	expect(link).toHaveAttribute("href", "/scheduling/s-9");
	expect(link.closest("[role=note]")).toHaveTextContent(
		"This week already has a published roster for this department. Only one roster can be published per week, so this schedule can’t be generated or published."
	);
	expect(screen.queryByRole("button", { name: "Publish roster" })).toBeNull();
	const items = await menuItemsOf(userEvent.setup());
	expect(items).toContain("Reject");
	expect(items).not.toContain("Regenerate this week");
	expect(readsOf(calls, PUBLISHED_WEEK)[0]?.search).toBe(
		`periodStart=${generatedScheduleFixture().periodStart}&coveredFrom=2026-10-12&coveredTo=2026-10-18`
	);
});

describe("a part beside a published part of its week", () => {
	/** The API's answer when Monday to Wednesday are published as s-9: only days overlapping them are held. */
	const publishedMondayToWednesday = (call: {
		search: string;
	}): ReturnType<typeof ok> => {
		const asked = new URLSearchParams(call.search);
		const overlaps = (asked.get("coveredFrom") ?? "") <= "2026-10-14";
		return ok({
			periodStart: "2026-10-12",
			scheduleId: overlaps ? "s-9" : null,
		});
	};
	const partRoutes = (
		coveredFrom: string
	): Parameters<typeof openRoster>[0] => ({
		...signedIn(["schedule:read", "schedule:generate", "schedule:publish"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED", coveredFrom })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`GET ${PUBLISHED_WEEK}`]: publishedMondayToWednesday,
	});

	it("given_aLaterPartBesideAPublishedEarlierPart_when_shown_then_noPublishedWeekCallout", async () => {
		const calls = await openRoster(partRoutes("2026-10-15"));

		await screen.findByRole("table", { name: "Roster" });
		await waitFor(() => {
			expect(readsOf(calls, PUBLISHED_WEEK)[0]?.search).toBe(
				"periodStart=2026-10-12&coveredFrom=2026-10-15&coveredTo=2026-10-18"
			);
		});
		expect(
			screen.queryByRole("link", { name: "Open the published roster" })
		).toBeNull();
	});

	it("given_aPartWhoseOwnDaysArePublished_when_shown_then_saysSo", async () => {
		await openRoster(partRoutes("2026-10-13"));

		expect(
			await screen.findByRole("link", { name: "Open the published roster" })
		).toHaveAttribute("href", "/scheduling/s-9");
	});
});

it("never asks about the week of a published roster itself", async () => {
	const calls = await openRoster({
		...signedIn(["schedule:read", "schedule:generate", "schedule:publish"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "PUBLISHED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});

	expect(
		await screen.findByRole("row", { name: /Aisha Rahman/ })
	).toBeInTheDocument();
	expect(readsOf(calls, PUBLISHED_WEEK)).toHaveLength(0);
	expect(
		screen.queryByRole("link", { name: "Open the published roster" })
	).toBeNull();
});

it("asks for a reason before rejecting a roster, then shows the reason", async () => {
	const calls = await openRoster({
		...signedIn(["schedule:read", "schedule:generate", "schedule:publish"]),
		[`GET ${SCHEDULE_READ}`]: [
			ok(generatedScheduleFixture({ status: "GENERATED" })),
			ok(generatedScheduleFixture({ status: "REJECTED" })),
		],
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`POST ${SCHEDULE}/rejection`]: ok(
			generatedScheduleFixture({ status: "REJECTED" })
		),
		...octoberRead(),
	});
	const user = userEvent.setup();

	await chooseFromMenu(user, "Reject");
	const dialog = screen.getByRole("dialog", { name: "Reject this roster?" });
	const confirm = within(dialog).getByRole("button", {
		name: "Confirm rejection",
	});
	expect(confirm).toHaveClass("bg-error-600");
	await user.click(confirm);
	expect(within(dialog).getByRole("alert")).toHaveTextContent(
		"Enter a reason for rejection."
	);
	expect(
		calls.filter(
			(call) => call.method === "POST" && call.path.startsWith(SCHEDULE)
		)
	).toHaveLength(0);

	await user.type(
		within(dialog).getByRole("textbox", { name: "Reason for rejection" }),
		"Two nights have no supervisor."
	);
	await user.click(confirm);

	const callout = (await screen.findByText(/^Rejected by José · /)).closest(
		"[role=note]"
	);
	expect(callout).toHaveTextContent(
		"Two nights have no supervisor. Regenerate once Siti is back."
	);
	expect(callout).toHaveTextContent(
		"Regenerate the roster, or delete the schedule."
	);
	expect(
		calls.find((call) => call.path === `${SCHEDULE}/rejection`)?.body
	).toEqual({ reason: "Two nights have no supervisor." });
	expect(
		screen.getByRole("button", { name: "Regenerate this week" })
	).toBeInTheDocument();
});

it("shows a refused decision inside the dialog and keeps it open", async () => {
	await openRoster({
		...signedIn(["schedule:read", "schedule:publish"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`POST ${SCHEDULE}/approval`]: problemReply(
			409,
			"SCHEDULE_ALREADY_DECIDED"
		),
	});
	const user = userEvent.setup();

	await user.click(
		await screen.findByRole("button", { name: "Publish roster" })
	);
	const dialog = screen.getByRole("dialog", { name: "Publish these days?" });
	await confirmOnceChecked(user, dialog, "Publish roster");

	expect(await within(dialog).findByRole("alert")).toHaveTextContent(
		"This roster was already published or rejected. Reload the page to see it."
	);
	expect(screen.getByRole("dialog")).toBeInTheDocument();
});

it("offers neither Publish nor Reject to someone without schedule:publish", async () => {
	await openRoster({
		...signedIn(["schedule:read"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});

	expect(await screen.findByText("To review")).toBeInTheDocument();
	expect(screen.queryByRole("button", { name: "Publish roster" })).toBeNull();
	expect(await menuItemsOf(userEvent.setup())).not.toContain("Reject");
});

it("withdraws a published roster's publication with a remark, back to To review", async () => {
	const calls = await openRoster({
		...signedIn(["schedule:read", "schedule:publish"]),
		[`GET ${SCHEDULE_READ}`]: [
			ok(generatedScheduleFixture({ status: "PUBLISHED" })),
			ok(
				generatedScheduleFixture({
					status: "GENERATED",
					publicationWithdrawnAt: "2026-10-13T09:00:00Z",
				})
			),
		],
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`POST ${SCHEDULE}/publication-withdrawal`]: ok(
			generatedScheduleFixture({
				status: "GENERATED",
				publicationWithdrawnAt: "2026-10-13T09:00:00Z",
			})
		),
	});
	const user = userEvent.setup();

	await chooseFromMenu(user, "Withdraw publication");
	const dialog = screen.getByRole("dialog", {
		name: "Withdraw these days?",
	});
	const confirm = within(dialog).getByRole("button", {
		name: "Withdraw publication",
	});
	await user.click(confirm);
	expect(within(dialog).getByRole("alert")).toHaveTextContent(
		"Enter a remark: everyone on this roster will read it."
	);
	expect(
		calls.filter(
			(call) => call.method === "POST" && call.path.startsWith(SCHEDULE)
		)
	).toHaveLength(0);

	await user.type(
		within(dialog).getByRole("textbox", {
			name: "Remark for the people on this roster",
		}),
		"  Wrong week went out.  "
	);
	await user.click(confirm);

	expect(await screen.findByText("To review")).toBeInTheDocument();
	expect(
		calls.find((call) => call.path === `${SCHEDULE}/publication-withdrawal`)
			?.body
	).toEqual({ remark: "Wrong week went out." });
	expect(await menuItemsOf(user)).not.toContain("Regenerate this week");
});

it("shows a refused withdrawal remark on its field and keeps the dialog open", async () => {
	await openRoster({
		...signedIn(["schedule:read", "schedule:publish"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "PUBLISHED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`POST ${SCHEDULE}/publication-withdrawal`]: problemReply(
			400,
			"INVALID_PUBLICATION_WITHDRAWAL_REMARK"
		),
	});
	const user = userEvent.setup();

	await chooseFromMenu(user, "Withdraw publication");
	const dialog = screen.getByRole("dialog", {
		name: "Withdraw these days?",
	});
	await user.type(
		within(dialog).getByRole("textbox", {
			name: "Remark for the people on this roster",
		}),
		"Wrong week"
	);
	await user.click(
		within(dialog).getByRole("button", { name: "Withdraw publication" })
	);

	expect(await within(dialog).findByRole("alert")).toHaveTextContent(
		"Enter a remark of up to 500 characters."
	);
	expect(screen.getByRole("dialog")).toBeInTheDocument();
});

it("offers Withdraw publication only on a published roster to someone with schedule:publish", async () => {
	await openRoster({
		...signedIn(["schedule:read"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "PUBLISHED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});

	expect(await screen.findByText("Published")).toBeInTheDocument();
	expect(await menuItemsOf(userEvent.setup())).not.toContain(
		"Withdraw publication"
	);
});

it("shows a chosen day's shift read-only", async () => {
	await openRoster({
		...signedIn([
			"schedule:read",
			"shift:read",
			"shift:update",
			"shift:delete",
		]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});
	const user = userEvent.setup();

	await user.click(
		await screen.findByRole("button", {
			name: "Ben Ong, Fri 11:00 – 13:00",
		})
	);

	const panel = screen.getByRole("complementary", { name: "Shift Details" });
	expect(panel).toHaveTextContent("Ben Ong");
	expect(panel).toHaveTextContent("ShiftLunch Rush");
	expect(panel).toHaveTextContent("RoleCashier");
	expect(panel).toHaveTextContent("Time11:00 – 13:00");
	expect(screen.queryByRole("button", { name: "Edit Shift" })).toBeNull();
	expect(screen.queryByRole("button", { name: "Delete Shift" })).toBeNull();
	expect(screen.queryByRole("button", { name: "Reassign Shift" })).toBeNull();
});

/** The frozen shifts and constraints that name the findings, readable with `shift:read` and `constraint:read`. */
const FROZEN_SETUP: Routes = {
	[`GET ${SCHEDULE}/shifts`]: ok(frozenShiftsFixture()),
	[`GET ${SCHEDULE}/constraints`]: ok(frozenConstraintsFixture()),
};

const generatedWith = (findings = generationFindingsFixture()): StubReply =>
	ok(
		generatedScheduleFixture({
			status: "GENERATED",
			generation: generationFixture({ findings }),
		})
	);

// Before any validation the generation's own gaps count; the warning never blocks publishing.
it("given_aShiftStillShort_when_publishing_then_theDialogWarnsWithTheCountAndStillPublishes", async () => {
	const calls = await openRoster({
		...signedIn(["schedule:read", "schedule:publish"]),
		...FROZEN_SETUP,
		[`GET ${SCHEDULE_READ}`]: generatedWith(),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`POST ${SCHEDULE}/approval`]: ok(
			generatedScheduleFixture({ status: "PUBLISHED" })
		),
	});
	const user = userEvent.setup();

	await user.click(
		await screen.findByRole("button", { name: "Publish roster" })
	);
	const dialog = screen.getByRole("dialog", { name: "Publish these days?" });
	expect(dialog).toHaveTextContent(
		"1 shift is still short of people, and staff will see the roster as it is. Find cover for it from Issues, or publish as it is."
	);
	await confirmOnceChecked(user, dialog, "Publish roster");

	await vi.waitFor(() => {
		expect(
			calls.some(
				(call) => call.method === "POST" && call.path === `${SCHEDULE}/approval`
			)
		).toBe(true);
	});
});

it("given_noShiftShort_when_publishing_then_noWarning", async () => {
	await openRoster({
		...signedIn(["schedule:read", "schedule:publish"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({
				status: "GENERATED",
				generation: generationFixture({ findings: null }),
			})
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});
	const user = userEvent.setup();

	await user.click(
		await screen.findByRole("button", { name: "Publish roster" })
	);

	expect(
		screen.getByRole("dialog", { name: "Publish these days?" })
	).not.toHaveTextContent(/still short/);
});

it("counts what the engine found on one Issues button and lists it in the side panel", async () => {
	const calls = await openRoster({
		...signedIn(["schedule:read", "shift:read", "constraint:read"]),
		...FROZEN_SETUP,
		[`GET ${SCHEDULE_READ}`]: generatedWith(),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});
	const user = userEvent.setup();

	// What is to fix: the shift short and Ben's run; nothing asked "if possible".
	const issues = await screen.findByRole("button", {
		name: "Issues: 2 to fix, 0 could not be met",
	});
	expect(issues).toHaveAttribute("aria-expanded", "false");
	// Only the note that the roster isn't published; findings stay in the Issues panel.
	expect(screen.getByRole("note")).toHaveTextContent("Not published.");
	expect(screen.queryByRole("region", { name: /Setup issues/ })).toBeNull();
	await user.click(issues);

	const panel = screen.getByRole("complementary", { name: "Issues" });
	expect(issues).toHaveAttribute("aria-expanded", "true");
	expect(issues).toHaveAttribute("aria-controls", panel.id);

	expect(panel).toHaveTextContent("2 to fix");
	const rows = await issueRowsText(user, panel);
	expect(rows).toContain("No one in this schedule can take Breakfast Prep.");
	// The app's own sentence stands alone; the engine's is not repeated under it.
	expect(rows).not.toContain(
		"Shift Breakfast Prep: no employee holds an eligible role."
	);
	expect(rows).toMatch(/Chen Wei · Sun, Oct 18.*Chen Wei covers the Sunday/);
	expect(rows).toMatch(
		/^Must fix1 Front Desk Staff short.*Rule: Morning cover/m
	);
	expect(rows).toMatch(
		/^Must fix.*Ben Ong.*Ben Ong works more than five days/m
	);
	expect(screen.queryByRole("dialog")).toBeNull();
	await waitFor(() => {
		expect(readsOf(calls, `${SCHEDULE}/constraints`)).toHaveLength(1);
	});

	await user.click(issues);
	expect(screen.queryByRole("complementary", { name: "Issues" })).toBeNull();
});

it("opens on the side panel its link names, and keeps what is opened in the URL", async () => {
	await openRoster(
		{
			...signedIn(),
			[`GET ${SCHEDULE_READ}`]: generatedWith(),
			[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		},
		`${ROSTER_URL}?panel=issues&week=2026-10-12`
	);
	const user = userEvent.setup();

	expect(
		await screen.findByRole("complementary", { name: "Issues" })
	).toBeInTheDocument();
	await user.click(screen.getByRole("button", { name: /^Issues: / }));

	expect(screen.queryByRole("complementary", { name: "Issues" })).toBeNull();
	expect(app?.router.state.location.search).toEqual({ week: "2026-10-12" });
});

it("opens Issues narrowed to the member its link names", async () => {
	await openRoster(
		{
			...signedIn(),
			[`GET ${SCHEDULE_READ}`]: generatedWith(),
			[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		},
		`${ROSTER_URL}?panel=issues&member=m-2&week=2026-10-12`
	);

	const panel = await screen.findByRole("complementary", { name: "Issues" });
	expect(
		within(panel).getByRole("list", { name: "Active filters" })
	).toHaveTextContent("Ben Ong");
	const rows = await issueRowsText(userEvent.setup(), panel);
	expect(rows).toContain("Ben Ong works more than five days in a row.");
	expect(rows).not.toContain("Chen Wei covers the Sunday swing alone.");
});

it("names findings without reading the setup it can't see", async () => {
	const calls = await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: generatedWith(),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});
	const user = userEvent.setup();

	await user.click(await screen.findByRole("button", { name: /^Issues: / }));

	const rows = await issueRowsText(
		user,
		screen.getByRole("complementary", { name: "Issues" })
	);
	expect(rows).toContain("Rule: People on a shift");
	expect(rows).toContain("No one in this schedule can take one of its shifts.");
	expect(readsOf(calls, `${SCHEDULE}/shifts`)).toHaveLength(0);
	expect(readsOf(calls, `${SCHEDULE}/constraints`)).toHaveLength(0);
});

it("counts findings in the row and day headers, opens them in Issues, and says a day's in the panel its tile opens", async () => {
	await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: generatedWith(),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});
	const user = userEvent.setup();

	const roster = await screen.findByRole("table", { name: "Roster" });
	expect(
		within(roster).getByRole("button", {
			name: "Saturday, October 17: 1 person short. Show in Issues",
		})
	).toBeInTheDocument();
	expect(within(roster).queryByRole("button", { name: /^Sunday/ })).toBeNull();
	await user.click(
		within(roster).getByRole("button", {
			name: "Chen Wei, Sun 14:00 – 22:00, needs a look: 1",
		})
	);

	const notes = screen.getByRole("region", { name: "Needs a look" });
	expect(
		within(notes).getByText("Chen Wei covers the Sunday swing alone.").tagName
	).toBe("Q");
	await user.click(
		within(roster).getByRole("button", {
			name: "Ben Ong: 1 issue. Show in Issues",
		})
	);

	expect(screen.getByRole("button", { name: /^Issues: / })).toHaveAttribute(
		"aria-expanded",
		"true"
	);
	expect(
		screen.getByRole("heading", { level: 2, name: "Issues" })
	).toHaveFocus();
	expect(app?.router.state.location.search).toMatchObject({
		panel: "issues",
		member: "m-2",
	});
	expect(
		await issueRowsText(
			user,
			screen.getByRole("complementary", { name: "Issues" })
		)
	).toContain("Ben Ong works more than five days in a row.");
});

it("shows nothing about findings when the engine found nothing", async () => {
	await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: generatedWith(emptyFindingsFixture()),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});

	const roster = await screen.findByRole("table", { name: "Roster" });
	expect(screen.queryByRole("button", { name: /^Issues/ })).toBeNull();
	expect(
		within(roster).queryByRole("button", { name: / issues?\. Show in Issues$/ })
	).toBeNull();
});

/** A starting context as `GET …/starting-context` answers it, frozen at generation. */
const startingContextReply = (
	staleMemberProfileIds: Array<string>
): StubReply =>
	ok({
		frozen: true,
		staleMemberProfileIds,
		members: [
			{
				memberProfileId: "mp-1",
				displayName: "Aisha Rahman",
				consecutiveWorkingDays: 3,
				trailingSevenDays: "OWWWOOW",
				source: "PUBLISHED",
			},
			{
				memberProfileId: "mp-2",
				displayName: "Ben Ong",
				consecutiveWorkingDays: 0,
				trailingSevenDays: "OOOOOOO",
				source: "PUBLISHED",
			},
		],
	});

it("lists where members started the week, and that it changed since, under Issues rather than on the roster", async () => {
	const calls = await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`GET ${SCHEDULE}/starting-context`]: startingContextReply(["mp-2"]),
	});

	const roster = await screen.findByRole("table", { name: "Roster" });
	const user = userEvent.setup();
	await user.click(await screen.findByRole("button", { name: /^Issues: / }));

	const panel = screen.getByRole("complementary", { name: "Issues" });
	const rows = await issueRowsText(user, panel);
	// Three days worked before Monday make Monday the fourth day of the run, said once.
	expect(
		rows.match(/Aisha Rahman has worked 3 days in a row before/g)
	).toHaveLength(1);
	// The week before having changed is one row: a title, then what it means and what to do.
	expect(
		within(panel).getByText("1 person’s days before this week changed")
	).toBeInTheDocument();
	expect(rows).toContain(
		"This roster was generated from what was known then. To plan from the days as they are now, regenerate the month from its page."
	);
	expect(within(roster).queryByText(/in a row before this week/)).toBeNull();
	// Only the note that the roster isn't published; findings stay in the Issues panel.
	expect(screen.getByRole("note")).toHaveTextContent("Not published.");
	expect(readsOf(calls, `${SCHEDULE}/starting-context`)).toHaveLength(1);
});

it("shows the roster without starting points when they can't be read", async () => {
	await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		// No starting-context route: the API answers 404.
	});

	const roster = await screen.findByRole("table", { name: "Roster" });
	expect(within(roster).getAllByRole("row")).toHaveLength(4);
	expect(within(roster).queryByText(/in a row before this week/)).toBeNull();
	expect(
		screen.queryByText(/changed after this roster was generated/)
	).toBeNull();
});

it("reads a schedule being generated every 15 seconds until its roster is ready", async () => {
	vi.useFakeTimers({ shouldAdvanceTime: true, now: IN_THE_FIXTURE_WEEK });
	const calls = await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: [
			ok(generatedScheduleFixture({ status: "GENERATION_REQUESTED" })),
			ok(generatedScheduleFixture({ status: "GENERATION_REQUESTED" })),
			ok(generatedScheduleFixture({ status: "GENERATED" })),
		],
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});

	expect(await screen.findByRole("note")).toHaveTextContent(
		"This schedule is being generated."
	);
	expect(screen.getByText("Generation requested")).toBeInTheDocument();
	expect(readsOf(calls, SCHEDULE_READ)).toHaveLength(1);

	await vi.advanceTimersByTimeAsync(15_000);
	expect(readsOf(calls, SCHEDULE_READ)).toHaveLength(2);
	expect(screen.getByRole("note")).toHaveTextContent(
		"This schedule is being generated."
	);
	expect(readsOf(calls, ASSIGNMENTS)).toHaveLength(0);

	await vi.advanceTimersByTimeAsync(15_000);
	expect(
		await screen.findByRole("row", { name: /Aisha Rahman/ })
	).toBeInTheDocument();
	expect(readsOf(calls, SCHEDULE_READ)).toHaveLength(3);
	expect(readsOf(calls, ASSIGNMENTS)).toHaveLength(1);

	await vi.advanceTimersByTimeAsync(45_000);
	expect(readsOf(calls, SCHEDULE_READ)).toHaveLength(3);
});

it("explains a failed run by its error code, without asking for a roster", async () => {
	const calls = await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATION_FAILED" })
		),
	});

	const panel = await screen.findByRole("region", {
		name: "Why it wasn’t generated",
	});
	expect(panel).toHaveTextContent(
		"The engine couldn’t use this schedule’s shifts and constraints."
	);
	expect(panel).toHaveTextContent("Error code: snapshot_invalid");
	expect(screen.getByText("Generation failed")).toBeInTheDocument();
	expect(screen.queryByRole("table", { name: "Roster" })).toBeNull();
	expect(readsOf(calls, ASSIGNMENTS)).toHaveLength(0);
});

it("quotes the engine's reason and errors by member when no roster could meet the rules", async () => {
	await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({
				status: "GENERATION_FAILED",
				generation: generationFixture({
					status: "SUCCEEDED",
					engineOutcome: "INFEASIBLE",
					errorCode: null,
					findings: generationFindingsFixture({
						scheduleStatus: "INFEASIBLE",
						failureReason: "No roster satisfies the staffing rules",
						errors: [
							{
								employeeId: "mp-2",
								date: null,
								messages: ["Ben Ong cannot cover Saturday."],
							},
							{
								employeeId: "mp-9",
								date: "2026-10-17",
								messages: ["An unknown member is short of rest."],
							},
						],
						members: [
							{
								memberProfileId: "mp-2",
								membershipId: "m-2",
								displayName: "Ben Ong",
							},
							{
								memberProfileId: "mp-9",
								membershipId: null,
								displayName: null,
							},
						],
					}),
				}),
			})
		),
	});

	const panel = await screen.findByRole("region", {
		name: "Why it wasn’t generated",
	});
	expect(panel).toHaveTextContent(
		"No roster could meet every shift and constraint of this schedule."
	);
	expect(panel).not.toHaveTextContent("Error code");
	expect(
		within(panel).getByText("No roster satisfies the staffing rules").tagName
	).toBe("BLOCKQUOTE");
	const byMember = within(panel).getByRole("region", {
		name: "Notes by member",
	});
	expect(byMember).toHaveTextContent(
		"Notes by memberBen OngBen Ong cannot cover Saturday.mp-9Sat, Oct 17An unknown member is short of rest."
	);
	expect(
		within(byMember).getByText("Ben Ong cannot cover Saturday.").tagName
	).toBe("Q");
	expect(
		within(byMember).getByText("An unknown member is short of rest.").tagName
	).toBe("Q");
});

it("shows a draft reached by its URL with a link to its setup", async () => {
	const calls = await openRoster({
		...signedIn(),
		[`GET ${SCHEDULE_READ}`]: ok(scheduleFixture()),
	});

	expect(await screen.findByRole("note")).toHaveTextContent(
		"This schedule is still a draft, so it has no roster yet."
	);
	expect(screen.queryByRole("button", { name: MENU })).toBeNull();
	await userEvent.click(screen.getByRole("button", { name: "View setup" }));
	await waitFor(() => {
		expect(app?.router.state.location.pathname).toBe("/scheduling/new");
	});
	expect(readsOf(calls, ASSIGNMENTS)).toHaveLength(0);
});

it.each([
	["without schedule:read anywhere", [], undefined],
	["the API doesn't know", ["schedule:read"], { status: 404 }],
	["the API refuses", ["schedule:read"], { status: 403 }],
] as const)(
	"says a schedule %s can't be shown",
	async (_, permissions, reply) => {
		const calls = await openRoster({
			...signedIn([...permissions]),
			...(reply && { [`GET ${SCHEDULE_READ}`]: reply }),
		});

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"This schedule doesn’t exist or you don’t have permission to see it."
		);
		expect(screen.queryByRole("link", { name: "View setup" })).toBeNull();
		if (!reply) expect(readsOf(calls, SCHEDULE_READ)).toHaveLength(0);
	}
);

it("names the schedule's Branch in the header as text, keeping the list's Branch for the way back", async () => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	stubApi({
		...signedIn(),
		"GET /api/v1/me/workspace": {
			status: 200,
			body: envelope(twoBranchSchedulingWorkspace(["schedule:read"])),
		},
		[`GET ${SCHEDULE_READ}`]: ok(scheduleFixture()),
	});
	app = await openApp(`${ROSTER_URL}?branch=all`);
	renderAuthApp(app);
	await screen.findByRole("note");

	const header = screen.getByRole("banner");
	expect(
		within(header).queryByRole("button", { name: "Branch" })
	).not.toBeInTheDocument();
	expect(within(header).getByText("Main branch")).toBeVisible();
	expect(app.router.state.location.search).toMatchObject({ branch: "all" });
});

/** The roster's hand-change routes (hrms-backend-v2 docs/adr/0062). */
const ROSTER_CHANGES = `${SCHEDULE}/roster-changes`;

/** Aisha's Monday as the roster names it. */
const aishaMonday = (): ScheduleAssignment =>
	scheduleAssignmentsFixture().find(
		(row) => row.member?.membershipId === "m-1" && row.day === "2026-10-12"
	)!;

/**
 * A generated (or, with `status`, published) roster that someone holding
 * `schedule:edit_shift` (and neither `schedule:update` nor `shift:read`)
 * changes by hand: the schedule, its roster and its latest change follow
 * what was applied.
 */
const editableRoster = (
	routes: Routes = {},
	status: "GENERATED" | "PUBLISHED" = "GENERATED"
): {
	routes: Routes;
	landed: { revision: number; rows: Array<ScheduleAssignment> };
} => {
	const landed = { revision: 1, rows: scheduleAssignmentsFixture() };
	return {
		landed,
		routes: {
			...signedIn(["schedule:read", "schedule:edit_shift"]),
			[`GET ${SCHEDULE_READ}`]: () =>
				ok(
					generatedScheduleFixture({
						status,
						rosterRevision: landed.revision,
					})
				),
			[`GET ${ASSIGNMENTS}`]: () => ok(landed.rows),
			[`GET ${ROSTER_CHANGES}/shifts`]: ok(frozenShiftsFixture()),
			[`GET ${ROSTER_CHANGES}/latest`]: () =>
				ok({
					change:
						landed.revision === 2
							? rosterChangeFixture({
									assignments: [],
								})
							: null,
				}),
			[`POST ${ROSTER_CHANGES}/preview`]: ok(rosterChangePreviewFixture()),
			...routes,
		},
	};
};

const openAishaMonday = async (
	user: ReturnType<typeof userEvent.setup>
): Promise<HTMLElement> => {
	await user.click(
		await screen.findByRole("button", {
			name: "Aisha Rahman, Mon 09:00 – 15:00",
		})
	);
	return screen.getByRole("complementary", {
		name: "Aisha Rahman · Mon, Oct 12",
	});
};

it("changes a generated roster's day by hand: preview, apply, mark, then undo", async () => {
	const edited = editedAssignmentFixture(aishaMonday());
	const { routes, landed } = editableRoster({
		[`POST ${ROSTER_CHANGES}`]: () => {
			landed.revision = 2;
			landed.rows = landed.rows.map((row) =>
				row.assignmentId === edited.assignmentId ? edited : row
			);
			return {
				status: 201,
				body: envelope(rosterChangeFixture({ assignments: [edited] })),
			};
		},
		[`POST ${ROSTER_CHANGES}/rc-1/undo/preview`]: ok(
			rosterChangePreviewFixture({ expectedRevision: 2, checks: [] })
		),
		[`POST ${ROSTER_CHANGES}/rc-1/undo`]: () => {
			landed.revision = 3;
			landed.rows = scheduleAssignmentsFixture();
			return {
				status: 201,
				body: envelope(
					rosterChangeFixture({
						kind: "UNDO",
						fromRevision: 2,
						toRevision: 3,
						undoable: false,
						assignments: [aishaMonday()],
					})
				),
			};
		},
	});
	const calls = await openRoster(routes);
	const user = userEvent.setup();

	const panel = await openAishaMonday(user);
	expect(panel).toHaveTextContent(
		"NowFront Desk AM · 09:00 – 15:00 · Front Desk Lead"
	);
	await user.click(within(panel).getByRole("radio", { name: "Not working" }));

	expect(
		await within(panel).findByText("Front Desk AM, Mon, Oct 12: 2 → 1 person.")
	).toBeVisible();
	expect(panel).toHaveTextContent(
		"Working-time rules aren’t checked for changes made by hand. After you apply this, press Validate schedule."
	);
	expect(panel).toHaveTextContent(
		"Aisha Rahman Front Desk AM · 09:00 – 15:00 → Day off"
	);
	await user.click(within(panel).getByRole("button", { name: "Apply change" }));

	expect(await screen.findByRole("status", { name: "" })).toHaveTextContent(
		"Roster changed."
	);
	expect(
		await screen.findByRole("button", {
			name: "Aisha Rahman, Mon: Day off, changed",
		})
	).toBeVisible();
	expect(
		screen.queryByRole("complementary", { name: /Aisha Rahman ·/ })
	).toBeNull();
	const applied = calls.find(
		(call) => call.method === "POST" && call.path === ROSTER_CHANGES
	);
	expect(applied?.body).toEqual({
		expectedRevision: 1,
		cells: [
			{ membershipId: "m-1", day: "2026-10-12", kind: "OFF", dayType: "OFF" },
		],
	});
	await user.click(
		await screen.findByRole("button", { name: "Changed by hand: 1 day" })
	);
	expect(
		await screen.findByText("Last change: Aisha Rahman, Mon, Oct 12")
	).toBeVisible();
	expect(
		screen.getByRole("complementary", { name: "Changed" })
	).toHaveTextContent(/Aisha Rahman · Mon, Oct 12.*Front Desk AM/);

	await user.click(screen.getAllByRole("button", { name: "Undo" })[0]!);

	expect(
		await screen.findByRole("button", {
			name: "Aisha Rahman, Mon 09:00 – 15:00",
		})
	).toBeVisible();
	expect(
		calls.find((call) => call.path === `${ROSTER_CHANGES}/rc-1/undo`)?.body
	).toEqual({ expectedRevision: 2 });
});

it("asks before an undo that needs a tick and a remark, as an edit would", async () => {
	const edited = editedAssignmentFixture(aishaMonday());
	const { routes, landed } = editableRoster({
		[`POST ${ROSTER_CHANGES}`]: () => {
			landed.revision = 2;
			landed.rows = landed.rows.map((row) =>
				row.assignmentId === edited.assignmentId ? edited : row
			);
			return {
				status: 201,
				body: envelope(rosterChangeFixture({ assignments: [edited] })),
			};
		},
		[`POST ${ROSTER_CHANGES}/rc-1/undo/preview`]: ok(
			rosterChangePreviewFixture({
				expectedRevision: 2,
				checks: [
					rosterCheckFixture({
						code: "LEAVE_APPROVED",
						severity: "NEEDS_REMARK",
						membershipId: "m-1",
						countBefore: null,
						countAfter: null,
					}),
				],
				needsAcknowledgement: true,
				needsRemark: true,
				checksFingerprint: "e".repeat(64),
			})
		),
		[`POST ${ROSTER_CHANGES}/rc-1/undo`]: {
			status: 201,
			body: envelope(
				rosterChangeFixture({
					kind: "UNDO",
					fromRevision: 2,
					toRevision: 3,
					undoable: false,
				})
			),
		},
	});
	const calls = await openRoster(routes);
	const user = userEvent.setup();

	const panel = await openAishaMonday(user);
	await user.click(within(panel).getByRole("radio", { name: "Not working" }));
	await within(panel).findByText("Front Desk AM, Mon, Oct 12: 2 → 1 person.");
	await user.click(within(panel).getByRole("button", { name: "Apply change" }));
	await user.click(
		await screen.findByRole("button", { name: "Changed by hand: 1 day" })
	);
	await screen.findByText("Last change: Aisha Rahman, Mon, Oct 12");
	await user.click(screen.getAllByRole("button", { name: "Undo" })[0]!);

	const dialog = await screen.findByRole("dialog", {
		name: "Undo this change?",
	});
	expect(dialog).toHaveTextContent(
		"Aisha Rahman has approved leave on Mon, Oct 12."
	);
	const confirm = within(dialog).getByRole("button", { name: "Undo anyway" });
	expect(confirm).toBeDisabled();
	await user.click(
		within(dialog).getByRole("checkbox", { name: "I’ve read these checks" })
	);
	await user.type(
		within(dialog).getByRole("textbox", { name: /Remark \(required\)/ }),
		"Leave was cancelled by phone"
	);
	await user.click(confirm);

	await waitFor(() => {
		expect(
			calls.find((call) => call.path === `${ROSTER_CHANGES}/rc-1/undo`)?.body
		).toEqual({
			expectedRevision: 2,
			remark: "Leave was cancelled by phone",
			checksFingerprint: "e".repeat(64),
		});
	});
});

it("keeps the grid, its week and the open editor while a stale roster reloads", async () => {
	const { routes, landed } = editableRoster({
		[`POST ${ROSTER_CHANGES}/preview`]: (call) =>
			(call.body as { expectedRevision: number }).expectedRevision ===
			landed.revision
				? ok(rosterChangePreviewFixture({ expectedRevision: landed.revision }))
				: problemReply(409, "ROSTER_REVISION_CONFLICT"),
	});
	await openRoster(routes);
	const user = userEvent.setup();
	const panel = await openAishaMonday(user);
	// Someone else changed the roster meanwhile.
	landed.revision = 2;
	landed.rows = landed.rows.map((row) =>
		row.assignmentId === aishaMonday().assignmentId
			? editedAssignmentFixture(row)
			: row
	);

	await user.click(within(panel).getByRole("radio", { name: "Not working" }));
	expect(await within(panel).findByRole("alert")).toHaveTextContent(
		"Someone changed this roster since you opened it. Check your change again."
	);
	await user.click(
		within(panel).getByRole("button", { name: "Reload roster" })
	);

	expect(screen.getByRole("table", { name: "Roster" })).toBeInTheDocument();
	expect(
		screen.getByRole("complementary", { name: "Aisha Rahman · Mon, Oct 12" })
	).toBeInTheDocument();
	expect(
		await screen.findByRole("button", {
			// The editor's "Not working" is still chosen, so the day is still under review.
			name: "Aisha Rahman, Mon: Day off, changed, will change",
		})
	).toBeVisible();
	expect(screen.getByRole("table", { name: "Roster" })).toBeInTheDocument();
});

it("says the roster changed when someone else got there first, and reads it again", async () => {
	const { routes } = editableRoster({
		[`POST ${ROSTER_CHANGES}`]: problemReply(409, "ROSTER_REVISION_CONFLICT"),
	});
	const calls = await openRoster(routes);
	const user = userEvent.setup();

	const panel = await openAishaMonday(user);
	await user.click(within(panel).getByRole("radio", { name: "Not working" }));
	await within(panel).findByText("Front Desk AM, Mon, Oct 12: 2 → 1 person.");
	const readsBefore = readsOf(calls, SCHEDULE_READ).length;
	await user.click(within(panel).getByRole("button", { name: "Apply change" }));

	expect(await within(panel).findByRole("alert")).toHaveTextContent(
		"Someone changed this roster since you opened it. Check your change again."
	);
	await waitFor(() => {
		expect(readsOf(calls, SCHEDULE_READ).length).toBeGreaterThan(readsBefore);
	});
});

it("holds Apply on a check that needs a remark until it is ticked and a remark is written", async () => {
	const { routes } = editableRoster({
		[`POST ${ROSTER_CHANGES}/preview`]: ok(
			rosterChangePreviewFixture({
				checks: [
					rosterCheckFixture({
						code: "OUTSIDE_AVAILABILITY",
						severity: "NEEDS_REMARK",
						membershipId: "m-1",
						countBefore: null,
						countAfter: null,
					}),
				],
				needsAcknowledgement: true,
				needsRemark: true,
				checksFingerprint: "f".repeat(64),
			})
		),
		[`POST ${ROSTER_CHANGES}`]: {
			status: 201,
			body: envelope(rosterChangeFixture()),
		},
	});
	const calls = await openRoster(routes);
	const user = userEvent.setup();

	const panel = await openAishaMonday(user);
	await user.click(within(panel).getByRole("radio", { name: "Not working" }));
	expect(
		await within(panel).findByText(
			"Front Desk AM is outside Aisha Rahman’s availability on Mon, Oct 12."
		)
	).toBeVisible();
	const apply = within(panel).getByRole("button", { name: "Apply anyway" });
	expect(apply).toBeDisabled();

	await user.click(
		within(panel).getByRole("checkbox", { name: "I’ve read these checks" })
	);
	expect(apply).toBeDisabled();
	await user.type(
		within(panel).getByRole("textbox", { name: /Remark \(required\)/ }),
		"Asked to cover"
	);
	expect(apply).toBeEnabled();
	await user.click(apply);

	await waitFor(() => {
		expect(
			calls.find(
				(call) => call.method === "POST" && call.path === ROSTER_CHANGES
			)?.body
		).toEqual({
			expectedRevision: 1,
			cells: [
				{ membershipId: "m-1", day: "2026-10-12", kind: "OFF", dayType: "OFF" },
			],
			remark: "Asked to cover",
			checksFingerprint: "f".repeat(64),
		});
	});
});

it("keeps the roster read-only for someone who may only read it", async () => {
	await openRoster({
		...signedIn(["schedule:read"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});
	const user = userEvent.setup();

	await user.click(
		await screen.findByRole("button", {
			name: "Aisha Rahman, Mon 09:00 – 15:00",
		})
	);

	expect(
		screen.getByRole("complementary", { name: "Shift Details" })
	).toBeVisible();
	expect(screen.queryByRole("radio", { name: "Not working" })).toBeNull();
	expect(screen.queryByRole("button", { name: /Day off$/ })).toBeNull();
});

it("keeps the roster read-only for someone who may change a draft but not edit shifts", async () => {
	const calls = await openRoster({
		...signedIn(["schedule:read", "schedule:update", "shift:read"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`GET ${SCHEDULE}/shifts`]: ok(frozenShiftsFixture()),
	});
	const user = userEvent.setup();

	await user.click(
		await screen.findByRole("button", {
			name: "Aisha Rahman, Mon 09:00 – 15:00",
		})
	);

	expect(
		screen.getByRole("complementary", { name: "Shift Details" })
	).toBeVisible();
	expect(screen.queryByRole("radio", { name: "Not working" })).toBeNull();
	expect(readsOf(calls, `${ROSTER_CHANGES}/shifts`)).toHaveLength(0);
	expect(readsOf(calls, `${ROSTER_CHANGES}/latest`)).toHaveLength(0);
});

it("offers another shift to an editor without shift:read, from the frozen shifts the editor reads", async () => {
	const { routes } = editableRoster();
	const calls = await openRoster(routes);
	const user = userEvent.setup();

	const panel = await openAishaMonday(user);

	expect(
		await within(panel).findByRole("radio", { name: "Another shift" })
	).toBeVisible();
	expect(readsOf(calls, `${ROSTER_CHANGES}/shifts`)).toHaveLength(1);
	expect(readsOf(calls, `${SCHEDULE}/shifts`)).toHaveLength(0);
});

it("changes a published roster's day only after saying how many people will be told", async () => {
	const edited = editedAssignmentFixture(aishaMonday());
	const { routes, landed } = editableRoster(
		{
			[`POST ${ROSTER_CHANGES}`]: () => {
				landed.revision = 2;
				landed.rows = landed.rows.map((row) =>
					row.assignmentId === edited.assignmentId ? edited : row
				);
				return {
					status: 201,
					body: envelope(
						rosterChangeFixture({
							assignments: [edited],
							onPublishedRoster: true,
						})
					),
				};
			},
		},
		"PUBLISHED"
	);
	const calls = await openRoster(routes);
	const user = userEvent.setup();

	const panel = await openAishaMonday(user);
	await user.click(within(panel).getByRole("radio", { name: "Not working" }));
	expect(
		await within(panel).findByText(
			"Seen by schedulers of this department and by everyone whose day changes, both people in a swap included."
		)
	).toBeVisible();
	await user.click(within(panel).getByRole("button", { name: "Apply change" }));

	const confirm = screen.getByRole("dialog", {
		name: "Change the published roster?",
	});
	expect(confirm).toHaveTextContent("1 person will be told about this change.");
	expect(
		calls.filter(
			(call) => call.method === "POST" && call.path === ROSTER_CHANGES
		)
	).toHaveLength(0);
	await user.click(
		within(confirm).getByRole("button", { name: "Apply and notify" })
	);

	expect(
		await screen.findByRole("button", {
			name: "Aisha Rahman, Mon: Day off, changed",
		})
	).toBeVisible();
	expect(
		calls.filter(
			(call) => call.method === "POST" && call.path === ROSTER_CHANGES
		)
	).toHaveLength(1);
	expect(
		screen.queryByRole("dialog", { name: "Change the published roster?" })
	).toBeNull();
});

it("sends nothing when the person cancels a change to a published roster", async () => {
	const { routes } = editableRoster({}, "PUBLISHED");
	const calls = await openRoster(routes);
	const user = userEvent.setup();

	const panel = await openAishaMonday(user);
	await user.click(within(panel).getByRole("radio", { name: "Not working" }));
	await within(panel).findByText("Front Desk AM, Mon, Oct 12: 2 → 1 person.");
	await user.click(within(panel).getByRole("button", { name: "Apply change" }));
	await user.click(
		within(
			screen.getByRole("dialog", { name: "Change the published roster?" })
		).getByRole("button", { name: "Cancel" })
	);

	expect(
		calls.filter(
			(call) => call.method === "POST" && call.path === ROSTER_CHANGES
		)
	).toHaveLength(0);
	expect(panel).toBeVisible();
});

it("asks before undoing a change to a published roster, even when nothing stands against it", async () => {
	const edited = editedAssignmentFixture(aishaMonday());
	const { routes, landed } = editableRoster(
		{
			[`GET ${ROSTER_CHANGES}/latest`]: () =>
				ok({
					change: rosterChangeFixture({ onPublishedRoster: true }),
				}),
			[`POST ${ROSTER_CHANGES}/rc-1/undo/preview`]: ok(
				rosterChangePreviewFixture({ expectedRevision: 2, checks: [] })
			),
			[`POST ${ROSTER_CHANGES}/rc-1/undo`]: () => {
				landed.revision = 3;
				landed.rows = scheduleAssignmentsFixture();
				return {
					status: 201,
					body: envelope(
						rosterChangeFixture({
							kind: "UNDO",
							fromRevision: 2,
							toRevision: 3,
							undoable: false,
							onPublishedRoster: true,
							assignments: [aishaMonday()],
						})
					),
				};
			},
		},
		"PUBLISHED"
	);
	landed.revision = 2;
	landed.rows = landed.rows.map((row) =>
		row.assignmentId === edited.assignmentId ? edited : row
	);
	const calls = await openRoster(routes);
	const user = userEvent.setup();

	await user.click(
		await screen.findByRole("button", { name: "Changed by hand: 1 day" })
	);
	await user.click(await screen.findByRole("button", { name: "Undo" }));

	const confirm = await screen.findByRole("dialog", {
		name: "Undo this change?",
	});
	expect(confirm).toHaveTextContent("1 person will be told about this change.");
	expect(
		calls.filter((call) => call.path === `${ROSTER_CHANGES}/rc-1/undo`)
	).toHaveLength(0);
	await user.click(
		within(confirm).getByRole("button", { name: "Undo change" })
	);

	expect(
		await screen.findByRole("button", {
			name: "Aisha Rahman, Mon 09:00 – 15:00",
		})
	).toBeVisible();
	expect(
		calls.filter((call) => call.path === `${ROSTER_CHANGES}/rc-1/undo`)
	).toHaveLength(1);
});

it("keeps a rejected roster read-only even for someone who may edit shifts", async () => {
	await openRoster({
		...signedIn(["schedule:read", "schedule:edit_shift"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "REJECTED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});
	const user = userEvent.setup();

	await user.click(
		await screen.findByRole("button", {
			name: "Aisha Rahman, Mon 09:00 – 15:00",
		})
	);

	expect(
		screen.getByRole("complementary", { name: "Shift Details" })
	).toBeVisible();
});

it("never offers to delete a published schedule, even to someone who may delete schedules", async () => {
	await openRoster({
		...signedIn(["schedule:read", "schedule:delete"]),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "PUBLISHED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
	});
	const user = userEvent.setup();

	expect(await menuItemsOf(user)).toEqual([
		"View setup",
		"Details",
		"Export roster",
	]);
});

describe("the roster in its month", () => {
	/** Front Office's October 2026, as the month read answers it: s-0 published, s-1 (this roster) and s-2. */
	const OCTOBER = "/api/v1/companies/c-1/schedule-months/2026-10";
	const october = (
		thisWeek: Parameters<typeof monthWeekFixture>[0] = {}
	): ReturnType<typeof scheduleMonthFixture> =>
		scheduleMonthFixture({
			month: "2026-10",
			departmentName: "Front Office",
			weeks: [
				monthWeekFixture({
					periodStart: "2026-10-05",
					periodEnd: "2026-10-11",
					state: "PUBLISHED",
					scheduleId: "s-0",
				}),
				monthWeekFixture({
					periodStart: "2026-10-12",
					periodEnd: "2026-10-18",
					state: "TO_REVIEW",
					scheduleId: "s-1",
					...thisWeek,
				}),
				monthWeekFixture({
					periodStart: "2026-10-19",
					periodEnd: "2026-10-25",
					state: "TO_REVIEW",
					scheduleId: "s-2",
				}),
				monthWeekFixture({
					periodStart: "2026-10-26",
					periodEnd: "2026-11-01",
					state: "NOT_GENERATED",
					scheduleId: null,
					days: [],
					handChangedDays: null,
				}),
			],
		});
	/** The fixture's roster rows moved from the week of 12 Oct to the week of `monday`. */
	const assignmentsOfWeek = (monday: string): Array<ScheduleAssignment> => {
		const days = dayjs(monday).diff("2026-10-12", "day");
		return scheduleAssignmentsFixture().map((row) => ({
			...row,
			day: dayjs(row.day).add(days, "day").format("YYYY-MM-DD"),
		}));
	};
	it("goes back to its department timeline and steps to another week of its month, the arrows staying in the month", async () => {
		const calls = await openRoster({
			...signedIn(),
			[`GET ${SCHEDULE_READ}`]: ok(
				generatedScheduleFixture({ status: "GENERATED" })
			),
			[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
			[`GET ${OCTOBER}`]: ok(october()),
			"GET /api/v1/companies/c-1/schedules/s-2": ok(
				generatedScheduleFixture({
					scheduleId: "s-2",
					status: "GENERATED",
					periodStart: "2026-10-19",
					periodEnd: "2026-10-25",
				})
			),
			"GET /api/v1/companies/c-1/branches/b-1/departments/d-1/schedules/s-2/assignments":
				ok(assignmentsOfWeek("2026-10-19")),
		});
		const user = userEvent.setup();

		expect(
			await screen.findByRole("link", {
				name: "Back to the roster",
			})
		).toHaveAttribute(
			"href",
			"/scheduling/department?department=d-1&from=2026-10-12"
		);
		expect(readsOf(calls, OCTOBER)[0]?.search).toBe("departmentId=d-1");
		await waitFor(() => {
			expect(screen.getByRole("button", { name: "Week" })).toHaveTextContent(
				"· To review"
			);
		});
		await user.click(screen.getByRole("button", { name: "Week" }));
		const weeks = screen.getAllByRole("option");
		expect(weeks).toHaveLength(4);
		expect(weeks[3]).toHaveAttribute("aria-disabled", "true");
		await user.keyboard("{Escape}");

		await user.click(screen.getByRole("button", { name: "Next week" }));

		await waitFor(() => {
			expect(app?.router.state.location.pathname).toBe("/scheduling/s-2");
		});
		expect(screen.getByRole("button", { name: "Week" })).toHaveTextContent(
			"· To review"
		);
		// The month's last week has no schedule, so this is as far as the arrow goes.
		expect(screen.getByRole("button", { name: "Next week" })).toBeDisabled();
	});

	it("disables the arrow past the month's first week", async () => {
		await openRoster(
			{
				...signedIn(),
				"GET /api/v1/companies/c-1/schedules/s-0": ok(
					generatedScheduleFixture({
						scheduleId: "s-0",
						status: "PUBLISHED",
						periodStart: "2026-10-05",
						periodEnd: "2026-10-11",
					})
				),
				"GET /api/v1/companies/c-1/branches/b-1/departments/d-1/schedules/s-0/assignments":
					ok(assignmentsOfWeek("2026-10-05")),
				[`GET ${OCTOBER}`]: ok(october()),
			},
			"/scheduling/s-0"
		);

		await waitFor(() => {
			expect(screen.getByRole("button", { name: "Week" })).toHaveTextContent(
				"· Published"
			);
		});
		expect(
			screen.getByRole("button", { name: "Previous week" })
		).toBeDisabled();
	});

	// Each schedule is published on its own (API ADR-0130): an earlier week still to review holds nothing up.
	it("offers Publish on a generated week whose earlier week is generated and unpublished, not marked as waiting", async () => {
		const unpublishedEarlierWeek = {
			periodStart: "2026-10-05",
			periodEnd: "2026-10-11",
			state: "TO_REVIEW" as const,
			scheduleId: "s-0",
		};
		const october = scheduleMonthFixture({
			month: "2026-10",
			departmentName: "Front Office",
			weeks: [
				monthWeekFixture(unpublishedEarlierWeek),
				monthWeekFixture({
					periodStart: "2026-10-12",
					periodEnd: "2026-10-18",
					state: "TO_REVIEW",
					scheduleId: "s-1",
				}),
			],
		});
		await openRoster({
			...signedIn(["schedule:read", "schedule:publish"]),
			[`GET ${SCHEDULE_READ}`]: ok(
				generatedScheduleFixture({ status: "GENERATED" })
			),
			[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
			[`GET ${OCTOBER}`]: ok(october),
		});

		const publish = await screen.findByRole("button", {
			name: "Publish roster",
		});
		expect(publish).toBeEnabled();
		expect(publish).not.toHaveAccessibleDescription();
		expect(screen.getByText("To review")).toBeInTheDocument();
		expect(screen.queryByText(/first\./)).toBeNull();
	});

	it("offers Publish on the week under review", async () => {
		await openRoster({
			...signedIn(["schedule:read", "schedule:publish"]),
			[`GET ${SCHEDULE_READ}`]: ok(
				generatedScheduleFixture({ status: "GENERATED" })
			),
			[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
			[`GET ${OCTOBER}`]: ok(october()),
		});

		expect(
			await screen.findByRole("button", { name: "Publish roster" })
		).toBeEnabled();
		expect(screen.getByText("To review")).toBeInTheDocument();
	});

	it("shows no unpublished note on a published week", async () => {
		await openRoster({
			...signedIn(["schedule:read", "schedule:publish"]),
			[`GET ${SCHEDULE_READ}`]: ok(
				generatedScheduleFixture({ status: "PUBLISHED" })
			),
			[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
			[`GET ${OCTOBER}`]: ok(october({ state: "PUBLISHED" })),
		});

		expect(
			await screen.findByRole("row", { name: /Aisha Rahman/ })
		).toBeInTheDocument();
		expect(screen.queryByText("Not published.")).toBeNull();
	});
});

// Each thing on the roster is asked under its own key (hrms-backend-v2 docs/adr/0097).
describe("what a roster reader is offered", () => {
	const SHIFT_PREFERENCES = `${SCHEDULE}/shift-preferences`;
	const ROSTER_CHECK = `${SCHEDULE}/roster-check`;

	const generatedRoster = (permissions: Array<string>): Routes => ({
		...signedIn(permissions),
		[`GET ${SCHEDULE_READ}`]: ok(
			generatedScheduleFixture({ status: "GENERATED" })
		),
		[`GET ${ASSIGNMENTS}`]: ok(scheduleAssignmentsFixture()),
		[`GET ${SHIFT_PREFERENCES}`]: ok({ scheduleId: "s-1", preferences: [] }),
		[`POST ${ROSTER_CHECK}`]: ok(rulesCheckFixture()),
	});

	it("given_onlyTheRosterRead_when_opened_then_validateScheduleIsOfferedAndAsksTheCheck", async () => {
		const user = userEvent.setup();
		const calls = await openRoster(generatedRoster(["schedule:read"]));
		await screen.findByRole("row", { name: /Aisha Rahman/ });

		await user.click(screen.getByRole("button", { name: /Validate schedule/ }));

		await waitFor(() => {
			expect(postsOf(calls, ROSTER_CHECK)).toHaveLength(1);
		});
	});

	it("given_aNotClearedDay_when_opened_then_theGridMarksItsMember", async () => {
		await openRoster({
			...generatedRoster(["schedule:read"]),
			[`GET ${SCHEDULE}/clearance`]: ok({
				scheduleId: "s-1",
				days: [scheduleClearanceDayFixture()],
			}),
		});

		expect(
			await screen.findByRole("button", { name: /^Aisha Rahman: 1 issue/ })
		).toBeVisible();
	});

	it("given_noShiftPreferenceRead_when_opened_then_theRostersPreferencesAreNeverAsked", async () => {
		const calls = await openRoster(generatedRoster(["schedule:read"]));
		await screen.findByRole("row", { name: /Aisha Rahman/ });

		expect(readsOf(calls, SHIFT_PREFERENCES)).toHaveLength(0);
	});

	it("given_theShiftPreferenceRead_when_opened_then_theRostersPreferencesAreAsked", async () => {
		const calls = await openRoster(
			generatedRoster(["schedule:read", "shift_preference:read"])
		);
		await screen.findByRole("row", { name: /Aisha Rahman/ });

		await waitFor(() => {
			expect(readsOf(calls, SHIFT_PREFERENCES)).toHaveLength(1);
		});
	});
});
