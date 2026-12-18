import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetApiClient } from "@/common/api-client";
import {
	companyWideWorkspace,
	effectiveWorkspace,
	TEST_BRANCHES,
} from "@/common/testing/effectiveWorkspace";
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
import type { Schedule } from "@/features/scheduling/schedules/api";
import { monthSummaryFixture } from "@/features/scheduling/months/fixtures";
import {
	CONSTRAINT_FIXTURES,
	CONSTRAINT_OPTIONS_RESPONSE,
} from "@/features/scheduling/constraints/fixtures";
import { readinessFixture } from "@/features/scheduling/readiness/fixtures";
import {
	departmentShiftFixture,
	SHIFT_ROLE_OPTIONS,
} from "@/features/scheduling/shifts/fixtures";
import type { Workspace } from "@/features/workspace/api";
import {
	generatedScheduleFixture,
	scheduleFixture,
	schedulingWorkspace,
} from "@/features/scheduling/schedules/fixtures";

let app: OpenedApp | undefined;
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

it("shows API history and links to the saved schedule", async () => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	stubApi({
		"POST /api/v1/public/sessions/refreshes": accessPassReply(),
		"GET /api/v1/me": currentUserReply(),
		"GET /api/v1/me/workspace": {
			status: 200,
			body: envelope(schedulingWorkspace(["schedule:read"])),
		},
		"GET /api/v1/companies/c-1/schedules": {
			status: 200,
			body: envelope({
				content: [scheduleFixture({ name: "API schedule" })],
				page: { hasNext: false },
			}),
		},
	});
	app = await openApp("/scheduling");
	renderAuthApp(app);
	const history = await screen.findByRole("table", {
		name: "History",
	});
	const row = within(history).getByRole("row", { name: /API schedule/ });
	expect(within(row).getAllByText("Draft")[0]).toBeInTheDocument();
	expect(
		within(row).getByRole("link", {
			name: /^View the Front Office schedule for Oct 12\s?–\s?18, 2026$/,
		})
	).toHaveAttribute("href", expect.stringContaining("departmentId=d-1"));
});

it("shows a card per department, read from this week's month to 12 months ahead", async () => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	vi.useFakeTimers({ now: new Date(2026, 10, 12), toFake: ["Date"] });
	const calls = stubApi({
		"POST /api/v1/public/sessions/refreshes": accessPassReply(),
		"GET /api/v1/me": currentUserReply(),
		"GET /api/v1/me/workspace": {
			status: 200,
			body: envelope(schedulingWorkspace(["schedule:read"])),
		},
		"GET /api/v1/companies/c-1/schedules": {
			status: 200,
			body: envelope({ content: [], page: { hasNext: false } }),
		},
		"GET /api/v1/companies/c-1/schedule-months": {
			status: 200,
			body: envelope([monthSummaryFixture({ departmentName: "Front Office" })]),
		},
	});
	app = await openApp("/scheduling");
	renderAuthApp(app);

	const departments = await screen.findByRole("region", {
		name: "Departments",
	});
	expect(
		within(departments).getAllByRole("link", {
			name: "Open the Front Office roster",
		})[0]
	).toHaveAttribute("href", "/scheduling/department?department=d-1");
	expect(screen.queryByRole("region", { name: "November 2026" })).toBeNull();
	const read = calls.find(
		(call) => call.path === "/api/v1/companies/c-1/schedule-months"
	);
	expect(read?.search).toMatch(/^from=2026-11&to=2027-11/);
});

it("labels and tones every API status in the history", async () => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	const statuses = [
		{ status: "DRAFT", label: "Draft", background: "bg-neutral-400" },
		{
			status: "GENERATION_REQUESTED",
			label: "Generation requested",
			background: "bg-warning-100",
		},
		{ status: "GENERATED", label: "To review", background: "bg-warning-100" },
		{
			status: "GENERATION_FAILED",
			label: "Generation failed",
			background: "bg-error-100",
		},
		{ status: "PUBLISHED", label: "Published", background: "bg-success-100" },
		{ status: "REJECTED", label: "Rejected", background: "bg-error-100" },
		// A status a newer API adds still lists, as a neutral "Unknown".
		{ status: "ARCHIVED", label: "Unknown", background: "bg-neutral-400" },
	] as const;
	stubApi({
		"POST /api/v1/public/sessions/refreshes": accessPassReply(),
		"GET /api/v1/me": currentUserReply(),
		"GET /api/v1/me/workspace": {
			status: 200,
			body: envelope(schedulingWorkspace(["schedule:read"])),
		},
		"GET /api/v1/companies/c-1/schedules": {
			status: 200,
			body: envelope({
				content: statuses.map(({ status }) => {
					const overrides = { scheduleId: status, name: `${status} schedule` };
					if (status === "DRAFT") return scheduleFixture(overrides);
					if (status === "ARCHIVED")
						return { ...generatedScheduleFixture(overrides), status };
					return generatedScheduleFixture({ ...overrides, status });
				}),
				page: { hasNext: false },
			}),
		},
	});
	app = await openApp("/scheduling");
	renderAuthApp(app);
	const history = await screen.findByRole("table", {
		name: "History",
	});
	for (const { status, label, background } of statuses) {
		const row = within(history).getByRole("row", {
			name: new RegExp(`${status} schedule`),
		});
		expect(within(row).getAllByText(label)[0]).toHaveClass(background);
	}
});

it("opens a draft in the wizard and any other schedule's roster, from its history row", async () => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	const views = [
		{
			status: "DRAFT",
			href: "/scheduling/new?step=setup&scheduleId=DRAFT&departmentId=d-1",
		},
		{
			status: "GENERATION_REQUESTED",
			href: "/scheduling/GENERATION_REQUESTED",
		},
		{
			status: "GENERATED",
			href: "/scheduling/GENERATED",
		},
		{
			status: "GENERATION_FAILED",
			href: "/scheduling/GENERATION_FAILED",
		},
	] as const;
	stubApi({
		"POST /api/v1/public/sessions/refreshes": accessPassReply(),
		"GET /api/v1/me": currentUserReply(),
		"GET /api/v1/me/workspace": {
			status: 200,
			body: envelope(schedulingWorkspace(["schedule:read"])),
		},
		"GET /api/v1/companies/c-1/schedules": {
			status: 200,
			body: envelope({
				content: views.map(({ status }) => {
					const overrides = { scheduleId: status, name: `${status} schedule` };
					return status === "DRAFT"
						? scheduleFixture(overrides)
						: generatedScheduleFixture({ ...overrides, status });
				}),
				page: { hasNext: false },
			}),
		},
	});
	app = await openApp("/scheduling");
	renderAuthApp(app);
	const history = await screen.findByRole("table", {
		name: "History",
	});
	for (const { status, href } of views) {
		const name = /^View the Front Office schedule for /;
		const row = within(history).getByRole("row", {
			name: new RegExp(`${status} schedule`),
		});
		expect(within(row).getByRole("link", { name })).toHaveAttribute(
			"href",
			href
		);
	}
});

const SCHEDULE_PATH =
	"/api/v1/companies/c-1/branches/b-1/departments/d-1/schedules/s-1";

/** The delete dialog names the fixture's department and week (12 – 18 Oct 2026), as en-US writes it. */
const DELETE_TITLE =
	/^Delete the Front Office roster for Oct 12\s?–\s?18, 2026\?$/;

const listOf = (schedules: Array<Schedule>): StubReply => ({
	status: 200,
	body: envelope({ content: schedules, page: { hasNext: false } }),
});

/** The history's "More actions" menu for schedule s-1, opened. */
const openRowMenu = async (): Promise<void> => {
	const history = await screen.findByRole("table", {
		name: "History",
	});
	await userEvent.click(
		within(history).getByRole("button", {
			name: "More actions for Front Office - Week 42",
		})
	);
};

const openHistory = async (
	permissions: Array<string>,
	routes: Parameters<typeof stubApi>[0]
): Promise<ReturnType<typeof stubApi>> => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	const calls = stubApi({
		"POST /api/v1/public/sessions/refreshes": accessPassReply(),
		"GET /api/v1/me": currentUserReply(),
		"GET /api/v1/me/workspace": {
			status: 200,
			body: envelope(schedulingWorkspace(permissions)),
		},
		...routes,
	});
	app = await openApp("/scheduling");
	renderAuthApp(app);
	return calls;
};

it("offers no row menu without schedule:delete", async () => {
	await openHistory(["schedule:read"], {
		"GET /api/v1/companies/c-1/schedules": listOf([
			generatedScheduleFixture({ status: "GENERATED" }),
		]),
	});

	await screen.findByRole("table", { name: "History" });
	expect(
		screen.queryByRole("button", {
			name: "More actions for Front Office - Week 42",
		})
	).toBeNull();
});

it("deletes a schedule from its history row after a danger confirm naming its department and week", async () => {
	const calls = await openHistory(["schedule:read", "schedule:delete"], {
		"GET /api/v1/companies/c-1/schedules": [
			listOf([generatedScheduleFixture({ status: "GENERATED" })]),
			listOf([]),
		],
		[`DELETE ${SCHEDULE_PATH}`]: { status: 204 },
	});
	const user = userEvent.setup();

	await openRowMenu();
	await user.click(screen.getByRole("menuitem", { name: "Delete" }));
	const dialog = screen.getByRole("dialog", {
		name: DELETE_TITLE,
	});
	expect(dialog).toHaveTextContent(
		/This removes the Front Office roster for .+ from the roster page\. A roster that was generated is kept in History, where you can open it and put it back while its days are still free\./
	);
	const confirm = within(dialog).getByRole("button", {
		name: "Delete these days",
	});
	expect(confirm).toHaveClass("bg-error-600");
	await user.click(confirm);

	expect(await screen.findByText("No schedules yet.")).toBeInTheDocument();
	expect(screen.queryByRole("dialog")).toBeNull();
	expect(
		calls.filter(
			(call) => call.method === "DELETE" && call.path === SCHEDULE_PATH
		)
	).toHaveLength(1);
});

it("explains why a schedule being generated can't be deleted yet", async () => {
	const calls = await openHistory(["schedule:read", "schedule:delete"], {
		"GET /api/v1/companies/c-1/schedules": listOf([
			generatedScheduleFixture({ status: "GENERATION_REQUESTED" }),
		]),
	});
	const user = userEvent.setup();

	await openRowMenu();
	await user.click(screen.getByRole("menuitem", { name: "Delete" }));
	const dialog = screen.getByRole("dialog", {
		name: DELETE_TITLE,
	});
	expect(dialog).toHaveTextContent(
		"These days are being generated. You can delete them once the run finishes."
	);
	expect(
		within(dialog).getByRole("button", { name: "Delete these days" })
	).toBeDisabled();
	const footerClose = within(dialog)
		.getAllByRole("button", { name: "Close" })
		.find((button) => button.textContent === "Close");
	await user.click(footerClose!);

	expect(screen.queryByRole("dialog")).toBeNull();
	expect(calls.some((call) => call.method === "DELETE")).toBe(false);
});

it("shows a refused delete inside the dialog and keeps it open", async () => {
	await openHistory(["schedule:read", "schedule:delete"], {
		"GET /api/v1/companies/c-1/schedules": listOf([
			generatedScheduleFixture({ status: "GENERATED" }),
		]),
		[`DELETE ${SCHEDULE_PATH}`]: problemReply(
			409,
			"SCHEDULE_GENERATION_IN_PROGRESS"
		),
	});
	const user = userEvent.setup();

	await openRowMenu();
	await user.click(screen.getByRole("menuitem", { name: "Delete" }));
	const dialog = screen.getByRole("dialog", {
		name: DELETE_TITLE,
	});
	await user.click(
		within(dialog).getByRole("button", { name: "Delete these days" })
	);

	expect(await within(dialog).findByRole("alert")).toHaveTextContent(
		"This schedule is being generated. Try again once the run finishes."
	);
	expect(screen.getByRole("dialog")).toBeInTheDocument();
});

const SCHEDULES_PATH = "/api/v1/companies/c-1/schedules";
const FIRST_PAGE = "page=0&size=100&sort=updatedAt%2Cdesc";

const listSearchesOf = (calls: ReturnType<typeof stubApi>): Array<string> =>
	calls
		.filter((call) => call.path === SCHEDULES_PATH)
		.map((call) => call.search);

it("lists the header's one Branch and narrows it to a Department through Filters", async () => {
	const calls = await openHistory(["schedule:read"], {
		[`GET ${SCHEDULES_PATH}`]: listOf([scheduleFixture()]),
	});
	const user = userEvent.setup();
	await screen.findByRole("table", { name: "History" });

	// One Branch in reach: the header names it as text.
	expect(
		within(screen.getByRole("banner")).getByText("Main branch")
	).toBeVisible();
	await user.click(screen.getByRole("button", { name: "Filters" }));
	await user.click(screen.getByRole("button", { name: "Department" }));
	await user.click(screen.getByRole("option", { name: "Kitchen" }));

	await waitFor(() => {
		expect(app?.router.state.location.search).toEqual({ department: "d-2" });
	});
	expect(
		screen.getByRole("list", { name: "Active filters" })
	).toHaveTextContent("Department: Main branch › Kitchen");
	expect(listSearchesOf(calls)).toEqual([
		`${FIRST_PAGE}&branchId=b-1`,
		`${FIRST_PAGE}&branchId=b-1&departmentId=d-2`,
	]);

	await user.click(screen.getByRole("button", { name: "Clear filters" }));
	await waitFor(() => {
		expect(app?.router.state.location.search).toEqual({});
	});
});

it("lists every Branch once All branches is chosen, with every Department under its Branch", async () => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	// Orchard (Kitchen d-1, Bar d-2) and Tampines (Front d-3).
	const calls = stubApi({
		"POST /api/v1/public/sessions/refreshes": accessPassReply(),
		"GET /api/v1/me": currentUserReply(),
		"GET /api/v1/me/workspace": {
			status: 200,
			body: envelope(companyWideWorkspace(["schedule:read"])),
		},
		[`GET ${SCHEDULES_PATH}`]: listOf([scheduleFixture()]),
	});
	app = await openApp("/scheduling");
	renderAuthApp(app);
	const user = userEvent.setup();
	await screen.findByRole("table", { name: "History" });

	expect(screen.getByRole("button", { name: "Branch" })).toHaveTextContent(
		"Orchard"
	);
	await user.click(screen.getByRole("button", { name: "Branch" }));
	await user.click(screen.getByRole("option", { name: "All branches" }));
	await user.click(screen.getByRole("button", { name: "Filters" }));
	await user.click(screen.getByRole("button", { name: "Department" }));
	await user.click(
		within(screen.getByRole("group", { name: "Tampines" })).getByRole(
			"option",
			{ name: "Front" }
		)
	);

	await waitFor(() => {
		expect(app?.router.state.location.search).toEqual({
			branch: "all",
			department: "d-3",
		});
	});
	expect(
		screen.getByRole("list", { name: "Active filters" })
	).toHaveTextContent("Department: Tampines › Front");
	// A Department alone is unambiguous: no Branch is sent with it.
	expect(listSearchesOf(calls)).toEqual([
		`${FIRST_PAGE}&branchId=b-1`,
		FIRST_PAGE,
		`${FIRST_PAGE}&departmentId=d-3`,
	]);
});

it("offers no Filters while the header Branch has only one Department to choose", async () => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	// Orchard (Kitchen d-1, Bar d-2) and Tampines (Front d-3 only).
	stubApi({
		"POST /api/v1/public/sessions/refreshes": accessPassReply(),
		"GET /api/v1/me": currentUserReply(),
		"GET /api/v1/me/workspace": {
			status: 200,
			body: envelope(companyWideWorkspace(["schedule:read"])),
		},
		[`GET ${SCHEDULES_PATH}`]: listOf([scheduleFixture()]),
	});
	app = await openApp("/scheduling?branch=b-1");
	renderAuthApp(app);
	const user = userEvent.setup();
	await screen.findByRole("table", { name: "History" });
	expect(screen.getByRole("button", { name: "Filters" })).toBeVisible();

	await user.click(screen.getByRole("button", { name: "Branch" }));
	await user.click(screen.getByRole("option", { name: "Tampines" }));

	// Scheduling has no status filter, so a lone Department would leave the panel empty.
	await waitFor(() => {
		expect(
			screen.queryByRole("button", { name: "Filters" })
		).not.toBeInTheDocument();
	});
});

describe("the Scheduling link in the main navigation", () => {
	const openSchedulingAs = async (workspace: Workspace): Promise<void> => {
		vi.spyOn(window, "scrollTo").mockImplementation(() => {});
		stubApi({
			"POST /api/v1/public/sessions/refreshes": accessPassReply(),
			"GET /api/v1/me": currentUserReply(),
			"GET /api/v1/me/workspace": { status: 200, body: envelope(workspace) },
			"GET /api/v1/companies/c-1/schedules": {
				status: 200,
				body: envelope({ content: [], page: { hasNext: false } }),
			},
		});
		app = await openApp("/scheduling");
		renderAuthApp(app);
	};
	const schedulingLink = async (): Promise<HTMLElement | null> =>
		within(
			await screen.findByRole("navigation", { name: "Main navigation" })
		).queryByRole("link", { name: "Scheduling" });

	it("is not offered to someone who may read no schedule anywhere", async () => {
		await openSchedulingAs(schedulingWorkspace(["leave_request:read"]));

		expect(
			await screen.findByText("You do not have permission to view schedules.")
		).toBeVisible();
		expect(await schedulingLink()).not.toBeInTheDocument();
	});

	it("is offered when schedule:read is held at one Department only", async () => {
		const workspace = schedulingWorkspace([]);
		workspace.companies[0]?.branches[0]?.departments[0]?.permissions.push(
			"schedule:read"
		);
		await openSchedulingAs(workspace);

		expect(await schedulingLink()).toBeVisible();
	});

	it("is offered with only shift:read", async () => {
		await openSchedulingAs(schedulingWorkspace(["shift:read"]));

		expect(await schedulingLink()).toBeVisible();
	});

	it("is offered with only constraint:read", async () => {
		await openSchedulingAs(schedulingWorkspace(["constraint:read"]));

		expect(await schedulingLink()).toBeVisible();
	});
});

describe("Scheduling's tabs", () => {
	const COMPANY_SHIFTS = "/api/v1/companies/c-1/shifts";
	const COMPANY_CONSTRAINTS = "/api/v1/companies/c-1/constraints";
	const KITCHEN_SHIFTS =
		"/api/v1/companies/c-1/branches/b-1/departments/d-1/shifts";
	/** Morning cover in Orchard's Kitchen (d-1). */
	const kitchenCover = {
		...CONSTRAINT_FIXTURES[2]!,
		departmentName: "Kitchen",
		branchName: "Orchard",
	};
	/** Front Desk AM in Orchard's Kitchen (d-1). */
	const kitchenShift = {
		...departmentShiftFixture(),
		departmentName: "Kitchen",
		branchName: "Orchard",
	};

	const openScheduling = async (
		workspace: Workspace,
		path = "/scheduling",
		more: Parameters<typeof stubApi>[0] = {}
	): Promise<ReturnType<typeof stubApi>> => {
		vi.spyOn(window, "scrollTo").mockImplementation(() => {});
		const calls = stubApi({
			"POST /api/v1/public/sessions/refreshes": accessPassReply(),
			"GET /api/v1/me": currentUserReply(),
			"GET /api/v1/me/workspace": { status: 200, body: envelope(workspace) },
			[`GET ${SCHEDULES_PATH}`]: listOf([scheduleFixture()]),
			[`GET ${COMPANY_SHIFTS}`]: {
				status: 200,
				body: envelope([kitchenShift]),
			},
			[`GET ${KITCHEN_SHIFTS}`]: {
				status: 200,
				body: envelope([kitchenShift]),
			},
			[`GET ${COMPANY_CONSTRAINTS}`]: {
				status: 200,
				body: envelope([kitchenCover]),
			},
			...more,
		});
		app = await openApp(path);
		renderAuthApp(app);
		return calls;
	};
	const tabNames = async (): Promise<Array<string>> =>
		within(await screen.findByRole("tablist", { name: "Scheduling views" }))
			.getAllByRole("tab")
			.map((tab) => (tab.textContent ?? "").trim());

	it.each<[Array<string>, Array<string>]>([
		[
			["schedule:read", "shift:read", "constraint:read"],
			["Schedules", "Shifts", "Constraints"],
		],
		[
			["schedule:read", "shift:read"],
			["Schedules", "Shifts"],
		],
		[["schedule:read"], ["Schedules"]],
		[["shift:read"], ["Shifts"]],
		[["constraint:read"], ["Constraints"]],
	])("given_%j_when_opened_then_offersTabs_%j", async (keys, tabs) => {
		await openScheduling(companyWideWorkspace(keys));

		expect(await tabNames()).toEqual(tabs);
	});

	it("given_onlyShiftRead_when_opened_then_showsShiftsAndNamesItInTheUrl", async () => {
		await openScheduling(companyWideWorkspace(["shift:read"]));

		await screen.findByRole("row", { name: /Front Desk AM/ });
		await waitFor(() => {
			expect(app?.router.state.location.search).toEqual({ view: "shifts" });
		});
	});

	it("given_viewShifts_when_opened_then_listsTheCompanysShiftsInTheHeadersBranch", async () => {
		const calls = await openScheduling(
			companyWideWorkspace(["schedule:read", "shift:read"]),
			"/scheduling?view=shifts"
		);

		expect(
			await screen.findByRole("row", { name: /Front Desk AM/ })
		).toHaveTextContent("Kitchen");
		expect(
			calls
				.filter((call) => call.path === COMPANY_SHIFTS)
				.map((call) => call.search)
		).toEqual(["branchId=b-1"]);
	});

	it("given_jobTitleRead_when_constraintsShown_then_aLiveRuleAskingMoreThanHoldItsTitlesWarnsItsShiftsWillBeShort", async () => {
		/** A Kitchen job title held by `holderCount` people, as the job titles list answers it. */
		const jobTitle = (jobTitleId: string, holderCount: number): unknown => ({
			jobTitleId,
			branchId: "b-1",
			branchName: "Orchard",
			departmentId: "d-1",
			departmentName: "Kitchen",
			name: jobTitleId,
			description: null,
			status: "ACTIVE",
			holderCount,
			grade: null,
		});
		const calls = await openScheduling(
			companyWideWorkspace([
				"schedule:read",
				"constraint:read",
				"job_title:read",
			]),
			"/scheduling?view=constraints",
			{
				// Morning cover asks for at least 2 of these; only 1 person holds either.
				[`GET /api/v1/companies/c-1/job-titles`]: {
					status: 200,
					body: envelope({
						content: [
							jobTitle("front-desk-lead", 1),
							jobTitle("front-desk-staff", 0),
						],
						page: { totalElements: 2 },
					}),
				},
			}
		);

		const row = await screen.findByRole("listitem", { name: /Morning cover/ });
		await waitFor(() => {
			expect(
				within(row).getByText(/^It asks for 2, but only 1 person holds/)
			).toBeVisible();
		});
		// The check reads the live rule, never the generated rosters' staffing read.
		expect(
			calls.some((call) => call.path === `${SCHEDULES_PATH}/staffing`)
		).toBe(false);
	});

	it("given_noJobTitleRead_when_constraintsShown_then_flagsNothingForCapacity", async () => {
		const calls = await openScheduling(
			companyWideWorkspace(["constraint:read"]),
			"/scheduling?view=constraints"
		);

		const row = await screen.findByRole("listitem", { name: /Morning cover/ });
		expect(within(row).queryByText("Needs attention")).toBeNull();
		expect(
			calls.some((call) => call.path === "/api/v1/companies/c-1/job-titles")
		).toBe(false);
	});

	it("given_viewConstraints_when_opened_then_listsTheCompanysConstraintsInTheHeadersBranch", async () => {
		const calls = await openScheduling(
			companyWideWorkspace(["schedule:read", "constraint:read"]),
			"/scheduling?view=constraints"
		);

		expect(
			await screen.findByRole("listitem", { name: /Morning cover/ })
		).toHaveTextContent("Kitchen");
		expect(
			calls
				.filter((call) => call.path === COMPANY_CONSTRAINTS)
				.map((call) => call.search)
		).toEqual(["branchId=b-1"]);
	});

	it("given_theShiftsTab_when_aDepartmentIsChosen_then_readsThatDepartmentsShifts", async () => {
		const calls = await openScheduling(
			companyWideWorkspace(["shift:read"]),
			"/scheduling?view=shifts"
		);
		const user = userEvent.setup();
		await screen.findByRole("row", { name: /Front Desk AM/ });

		await user.click(screen.getByRole("button", { name: "Filters" }));
		await user.click(screen.getByRole("button", { name: "Department" }));
		await user.click(screen.getByRole("option", { name: "Kitchen" }));

		await waitFor(() => {
			expect(calls.map((call) => call.path)).toContain(KITCHEN_SHIFTS);
		});
		expect(app?.router.state.location.search).toEqual({
			view: "shifts",
			department: "d-1",
		});
	});

	it("given_theShiftsTab_when_opened_then_theHeaderOffersTheBranchesWhereShiftReadIsHeld", async () => {
		// schedule:read across the company; shift:read at Tampines (b-2) only.
		const workspace = effectiveWorkspace({
			companies: [
				{
					uuid: "c-1",
					name: "Company c-1",
					permissions: ["schedule:read"],
					branches: TEST_BRANCHES.map((branch) => ({
						...branch,
						permissions: branch.uuid === "b-2" ? ["shift:read"] : [],
					})),
				},
			],
		});
		await openScheduling(workspace, "/scheduling?view=shifts");
		const user = userEvent.setup();

		// One Branch offered: the header names it as text.
		await waitFor(() => {
			expect(
				within(screen.getByRole("banner")).getByText("Tampines")
			).toBeVisible();
		});
		expect(
			within(screen.getByRole("banner")).queryByRole("button", {
				name: "Branch",
			})
		).toBeNull();

		await user.click(screen.getByRole("tab", { name: "Schedules" }));
		await waitFor(() => {
			expect(
				within(screen.getByRole("banner")).getByRole("button", {
					name: "Branch",
				})
			).toBeVisible();
		});
	});
});

describe("Scheduling's tabs: a rule named by the address", () => {
	const KITCHEN = "/api/v1/companies/c-1/branches/b-1/departments/d-1";
	/** The UUID an advisory's link names the rule by, and one no list holds. */
	const RULE_ID = "5d11a350-0928-4eab-8367-845c063bab2f";
	const UNKNOWN_ID = "0b0e7a3c-4f5d-4e8a-9c1b-2d3e4f5a6b7c";
	/** Opens Scheduling at `path`, Kitchen listing Morning cover and Front Desk AM under `rowId`. */
	const openTab = async (
		permissions: Array<string>,
		path: string,
		rowId = RULE_ID
	): Promise<void> => {
		const kitchenCover = {
			...CONSTRAINT_FIXTURES[2]!,
			constraintId: rowId,
			departmentName: "Kitchen",
			branchName: "Orchard",
		};
		const kitchenShift = {
			...departmentShiftFixture(),
			shiftId: rowId,
			departmentName: "Kitchen",
			branchName: "Orchard",
		};
		vi.spyOn(window, "scrollTo").mockImplementation(() => {});
		stubApi({
			"POST /api/v1/public/sessions/refreshes": accessPassReply(),
			"GET /api/v1/me": currentUserReply(),
			"GET /api/v1/me/workspace": {
				status: 200,
				body: envelope(companyWideWorkspace(permissions)),
			},
			[`GET ${KITCHEN}/constraints`]: {
				status: 200,
				body: envelope([kitchenCover]),
			},
			[`GET ${KITCHEN}/constraint-options`]: {
				status: 200,
				body: envelope(CONSTRAINT_OPTIONS_RESPONSE),
			},
			[`GET ${KITCHEN}/shifts`]: {
				status: 200,
				body: envelope([kitchenShift]),
			},
			[`GET ${KITCHEN}/shift-role-options`]: {
				status: 200,
				body: envelope(SHIFT_ROLE_OPTIONS),
			},
		});
		app = await openApp(path);
		renderAuthApp(app);
	};

	describe.each([
		{
			tab: "Constraints",
			view: "constraints",
			name: "rule",
			permissions: ["constraint:read", "constraint:update"],
			row: { role: "listitem", name: /Morning cover/ },
			dialog: "Edit constraint",
		},
		{
			tab: "Shifts",
			view: "shifts",
			name: "shift",
			permissions: ["shift:read", "shift:update"],
			row: { role: "row", name: /Front Desk AM/ },
			dialog: "Edit shift",
		},
	] as const)("on $tab", ({ view, name, permissions, row, dialog }) => {
		const address = (id: string): string =>
			`/scheduling?view=${view}&department=d-1&${name}=${id}`;
		const listed = (): Promise<HTMLElement> =>
			screen.findByRole(row.role, { name: row.name });

		it("opens the matching one for editing, and cleans the address on close", async () => {
			const user = userEvent.setup();
			await openTab([...permissions], address(RULE_ID));

			const opened = await screen.findByRole("dialog", { name: dialog });
			await user.click(within(opened).getByRole("button", { name: "Cancel" }));

			await waitFor(() => {
				expect(app?.router.state.location.search).toEqual({
					view,
					department: "d-1",
				});
			});
			expect(
				screen.queryByRole("dialog", { name: dialog })
			).not.toBeInTheDocument();
		});

		it("does nothing for an id the list does not hold", async () => {
			await openTab([...permissions], address(UNKNOWN_ID));

			await listed();
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});

		it("ignores a value that is not a UUID, even when a row has that id", async () => {
			await openTab([...permissions], address("front-desk"), "front-desk");

			await listed();
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});

		it("opens nothing for someone who may not edit it, as its row offers no Edit", async () => {
			await openTab([permissions[0]], address(RULE_ID));

			await listed();
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});
	});
});

describe("Scheduling's tabs: the way back to the wizard", () => {
	it("given_theWizardWaitingOnAReadyDepartment_when_onItsShifts_then_linksBackToSetupWithItsWeek", async () => {
		vi.spyOn(window, "scrollTo").mockImplementation(() => {});
		stubApi({
			"POST /api/v1/public/sessions/refreshes": accessPassReply(),
			"GET /api/v1/me": currentUserReply(),
			"GET /api/v1/me/workspace": {
				status: 200,
				body: envelope(companyWideWorkspace(["shift:read", "schedule:create"])),
			},
			"GET /api/v1/companies/c-1/branches/b-1/departments/d-1/shifts": {
				status: 200,
				body: envelope([]),
			},
			"GET /api/v1/companies/c-1/scheduling-readiness": {
				status: 200,
				body: envelope([readinessFixture()]),
			},
		});
		app = await openApp(
			"/scheduling?view=shifts&branch=b-1&department=d-1&next=create&week=2026-11-16"
		);
		renderAuthApp(app);

		expect(
			await screen.findByRole("link", { name: "Create schedule" })
		).toHaveAttribute(
			"href",
			// Links keep the header's Branch, as every link in the app does.
			"/scheduling/new?department=d-1&week=2026-11-16&branch=b-1"
		);
	});
});
