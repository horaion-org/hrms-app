import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectiveWorkspace } from "@/common/testing/effectiveWorkspace";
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

const COMPANY = "/api/v1/companies/c-1";
const PROFILE = `${COMPANY}/member-profiles/m-1`;
const WORKSPACE = "GET /api/v1/me/workspace";
const ASSIGN = `POST ${COMPANY}/branches/b-1/departments/d-1/access-role-assignments`;
const ASSIGN_IN_BAR = `POST ${COMPANY}/branches/b-1/departments/d-2/access-role-assignments`;
const REVOKE = `DELETE ${COMPANY}/access-role-assignments/a-1`;
const ALL = [
	"member_profile:read",
	"member_profile:update",
	"branch:read",
	"department:read",
	"job_title:read",
	"access_role:read",
	"access_role:assign",
];

const page = (content: Array<unknown>): StubReply => ({
	status: 200,
	body: envelope({ content, page: { totalElements: content.length } }),
});
/** `company` held company-wide, `kitchen` at department d-1 only. */
const workspaceReply = (
	company: Array<string>,
	kitchen: Array<string> = []
): StubReply => ({
	status: 200,
	body: envelope(
		effectiveWorkspace({
			companies: [
				{
					uuid: "c-1",
					name: "Company c-1",
					permissions: company,
					branches: [
						{
							uuid: "b-1",
							name: "Orchard",
							status: "ACTIVE",
							country: "SG",
							permissions: [],
							departments: [
								{
									uuid: "d-1",
									name: "Kitchen",
									status: "ACTIVE",
									permissions: kitchen,
								},
								{ uuid: "d-2", name: "Bar", status: "ACTIVE", permissions: [] },
							],
						},
					],
				},
			],
		})
	),
});
/** Granted company-wide only the job titles, and the profile keys at d-1. */
const kitchenHolder = (): StubReply =>
	workspaceReply(
		["job_title:read"],
		["member_profile:read", "member_profile:update"]
	);

const kent = (
	overrides: Record<string, unknown> = {}
): Record<string, unknown> => ({
	membershipId: "m-1",
	employeeCode: "EMP-10392",
	displayName: "Kent Chua",
	email: "kent.chua@company.com",
	phone: "+6583247931",
	branchId: "b-1",
	branchName: "Orchard",
	departmentId: "d-1",
	departmentName: "Kitchen",
	jobTitleId: "j-1",
	jobTitleName: "Pastry chef",
	status: "ACTIVE",
	dateOfBirth: "1987-03-22",
	employmentType: "FULL_TIME",
	hireDate: "2024-01-15",
	probationEndDate: null,
	endDate: null,
	reportsTo: { membershipId: "m-9", displayName: "Faris Ahmad" },
	invitationPending: false,
	...overrides,
});
/** The body a save of Kent, unchanged, sends. */
const kentBody = {
	displayName: "Kent Chua",
	email: "kent.chua@company.com",
	status: "ACTIVE",
	departmentId: "d-1",
	jobTitleId: "j-1",
	reportsToMembershipId: "m-9",
	dateOfBirth: "1987-03-22",
	phone: "+6583247931",
	employmentType: "FULL_TIME",
	hireDate: "2024-01-15",
	probationEndDate: null,
};
const role = (
	accessRoleId: string,
	name: string,
	overrides: Record<string, unknown> = {}
): unknown => ({
	accessRoleId,
	name,
	protectedRole: false,
	kind: "LOCAL",
	status: "ACTIVE",
	permissions: ["member_profile:read"],
	holderCount: 1,
	...overrides,
});
const assignment = (
	accessRoleAssignmentId: string,
	accessRoleId: string,
	departmentId: string | null
): unknown => ({
	accessRoleAssignmentId,
	companyId: "c-1",
	companyMembershipId: "m-1",
	accessRoleId,
	scope: departmentId ? "DEPARTMENT" : "COMPANY",
	branchId: null,
	departmentId,
	status: "ACTIVE",
});

type Route =
	| StubReply
	| Array<StubReply>
	| ((call: { search: string; body: unknown }) => StubReply);

const routes = (
	workspace: StubReply = workspaceReply(ALL),
	profile: Record<string, unknown> = kent()
): Record<string, Route> => {
	// The API keeps what was saved, so reading the profile again shows it.
	let current = profile;
	const saved = (call: { body: unknown }): StubReply => {
		current = { ...current, ...(call.body as object) };
		return { status: 200, body: envelope(current) };
	};
	return {
		"POST /api/v1/public/sessions/refreshes": accessPassReply(),
		"GET /api/v1/me": currentUserReply(),
		[WORKSPACE]: workspace,
		[`GET ${COMPANY}/member-profiles`]: page([
			kent(),
			kent({
				membershipId: "m-2",
				employeeCode: "EMP-2",
				displayName: "Wei Jun",
				email: "wei.jun@company.com",
				departmentId: "d-2",
				departmentName: "Bar",
			}),
		]),
		[`GET ${PROFILE}`]: () => ({ status: 200, body: envelope(current) }),
		// Every change goes to the person's own address, wherever they are.
		[`PUT ${PROFILE}`]: saved,
		[`GET ${COMPANY}/job-titles`]: page([
			{
				jobTitleId: "j-1",
				branchId: "b-1",
				branchName: "Orchard",
				departmentId: "d-1",
				departmentName: "Kitchen",
				name: "Pastry chef",
				description: null,
				status: "ACTIVE",
				holderCount: 1,
				grade: null,
			},
		]),
		[`GET ${COMPANY}/me/colleagues`]: page([
			{ membershipId: "m-9", displayName: "Faris Ahmad", status: "ACTIVE" },
		]),
		[`GET ${COMPANY}/access-roles`]: page([
			role("r-0", "Company owner", { protectedRole: true, kind: "COMPANY" }),
			role("r-1", "Supervisor", {
				permissions: ["member_profile:read", "leave_request:read"],
			}),
			role("r-2", "Manager"),
			role("r-3", "Admin"),
		]),
		[`GET ${COMPANY}/access-role-assignments`]: {
			status: 200,
			body: envelope([
				assignment("a-1", "r-1", "d-1"),
				assignment("a-3", "r-3", null),
			]),
		},
		[ASSIGN]: { status: 201 },
		[ASSIGN_IN_BAR]: { status: 201 },
		[REVOKE]: { status: 204 },
		[`POST ${PROFILE}/invitation`]: { status: 204 },
		[`GET ${PROFILE}/skills`]: { status: 200, body: envelope([]) },
	};
};

let app: OpenedApp | undefined;
beforeEach(() => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
	app?.disconnect();
	app?.queryClient.clear();
	app = undefined;
	endSession("expired");
	resetApiClient();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	localStorage.clear();
});

const open = async (entry = "/people/m-1"): Promise<OpenedApp> => {
	app = await openApp(entry);
	renderAuthApp(app);
	return app;
};

type User = ReturnType<typeof userEvent.setup>;
type Call = { method: string; path: string; body?: unknown };
const sent = (calls: Array<Call>, route: string): Array<unknown> =>
	calls
		.filter((call) => `${call.method} ${call.path}` === route)
		.map((call) => call.body);
const button = (name: RegExp | string): HTMLElement =>
	screen.getByRole("button", { name });
const textbox = (name: string): HTMLElement =>
	screen.getByRole("textbox", { name });
/** Each card's rows as "label: value". */
const rows = (card: string): Array<string> =>
	within(screen.getByRole("region", { name: card }))
		.getAllByRole("term")
		.map(
			(term) => `${term.textContent}: ${term.nextElementSibling?.textContent}`
		);
/** Opens the page ready to edit and waits for the form. */
const openEditing = async (
	reply?: Record<string, Route>
): Promise<{ opened: OpenedApp; calls: Array<Call> }> => {
	const calls = stubApi(reply ?? routes());
	const opened = await open("/people/m-1?edit=true");
	await screen.findByRole("textbox", { name: "Full name" });
	return { opened, calls };
};
const save = async (user: User): Promise<void> => {
	await user.click(button("Save changes"));
};
const choose = async (
	user: User,
	field: RegExp,
	option: string
): Promise<void> => {
	await user.click(button(field));
	await user.click(await screen.findByRole("option", { name: option }));
};
const moveToBar = async (user: User): Promise<void> => {
	// Enabled once the workspace has loaded.
	await waitFor(() => {
		expect(button(/^Department/)).toBeEnabled();
	});
	await choose(user, /^Department/, "Orchard › Bar");
};

describe("A person's profile", () => {
	it("opens from the People list and shows every field, a dash for what isn't set", async () => {
		const user = userEvent.setup();
		stubApi(routes());
		const opened = await open("/people");

		await user.click(
			await screen.findByRole("link", { name: "View Kent Chua" })
		);

		// The page's code is split from the list's, and its first load in a test takes a while.
		await waitFor(
			() => {
				expect(opened.router.state.status).toBe("idle");
			},
			{ timeout: 3000 }
		);
		expect(opened.router.state.location.pathname).toBe("/people/m-1");
		expect(
			await screen.findByRole("heading", { level: 1, name: "Kent Chua" })
		).toBeVisible();
		expect(
			screen.getByRole("link", { name: "Back to people overview" })
		).toHaveAttribute("href", "/people");
		// The header's badge comes first.
		expect(screen.getAllByText("Active")[0]).toHaveClass("bg-success-100");
		expect(screen.queryByText("Invited")).not.toBeInTheDocument();
		expect(screen.getAllByText("EMP-10392")[0]).toBeVisible();
		expect(rows("Personal information")).toEqual([
			"Full name: Kent Chua",
			"Date of birth: 22 Mar 1987",
			"Employee ID: EMP-10392",
		]);
		expect(rows("Contact information")).toEqual([
			"Phone number: +6583247931",
			"Email address: kent.chua@company.com",
		]);
		expect(rows("Employment information")).toEqual([
			"Employment type: Full-time",
			"Hire date: 15 Jan 2024",
			"Probation end date: —",
			"Employment status: Active",
		]);
		await waitFor(() => {
			expect(rows("Department & role information")).toEqual([
				"Job title: Pastry chef",
				"Department: Kitchen",
				"Manager: Faris Ahmad",
				"Access role: Supervisor, Admin",
			]);
		});
		// What those roles give, place by place: Admin company-wide, Supervisor at Kitchen.
		const access = screen.getByRole("region", { name: "Access" });
		expect(access).toHaveTextContent("Only places you can see are shown.");
		expect(
			within(access)
				.getAllByRole("listitem")
				.map((entry) => entry.textContent)
		).toEqual([
			"Whole companyThrough AdminPeople: View",
			"Orchard › KitchenThrough SupervisorPeople: ViewLeave: View",
		]);
		expect(button("Copy phone number")).toBeVisible();
		expect(button("Copy email address")).toBeVisible();
		// Notes need their own key, which this person lacks; a photo is not part of this page yet.
		await waitFor(() => {
			expect(
				screen
					.getAllByRole("heading", { level: 2 })
					.map((heading) => heading.textContent)
			).toEqual([
				"Personal information",
				"Contact information",
				"Employment information",
				"Department & role information",
				"Access",
				"Skills & proficiency (0)",
				"Grades",
				"Assigned site",
			]);
		});
	});

	it("leaves out the access role for someone who may not read roles, and shows a pending invitation", async () => {
		stubApi(
			routes(
				workspaceReply(["member_profile:read"]),
				kent({ invitationPending: true })
			)
		);
		await open();

		await screen.findByRole("heading", { level: 1, name: "Kent Chua" });
		expect(screen.getByText("Invited")).toBeVisible();
		expect(rows("Department & role information")).toEqual([
			"Job title: Pastry chef",
			"Department: Kitchen",
			"Manager: Faris Ahmad",
		]);
		expect(
			screen.queryByRole("region", { name: "Access" })
		).not.toBeInTheDocument();
	});

	it.each([
		problemReply(404, "MEMBER_PROFILE_NOT_FOUND"),
		problemReply(403, "AUTHORIZATION_DENIED"),
	])("says the person isn't available, never why: %j", async (reply) => {
		const calls = stubApi({ ...routes(), [`GET ${PROFILE}`]: reply });
		await open();

		expect(
			await screen.findByText(
				"This person isn’t available. They may not exist, or you may not have access to them."
			)
		).toHaveAttribute("role", "alert");
		// A 403 reloads the workspace at most once, and nothing asks again.
		const settle = (): Promise<unknown> =>
			new Promise((resolve) => {
				setTimeout(resolve, 300);
			});
		await settle();
		const reads = sent(calls, `GET ${PROFILE}`).length;
		const workspaces = sent(calls, WORKSPACE).length;
		expect(workspaces).toBeLessThanOrEqual(2);
		await settle();
		expect(sent(calls, `GET ${PROFILE}`)).toHaveLength(reads);
		expect(sent(calls, WORKSPACE)).toHaveLength(workspaces);
		expect(screen.queryByText(/API says/)).not.toBeInTheDocument();
		expect(
			screen.getByRole("link", { name: "Back to people overview" })
		).toBeVisible();
	});
});

describe("A person's default access", () => {
	const DEFAULTS = `GET ${COMPANY}/default-access-rules`;
	const RECIPIENT = `GET ${COMPANY}/default-access-recipients/m-1`;
	// Supervisor for the whole company, applied in each person's own department.
	const companyDefault = {
		defaultAccessRuleId: "x",
		accessRoleId: "r-1",
		setAt: "COMPANY",
		branchId: null,
		departmentId: null,
		appliesTo: "OWN_DEPARTMENT",
	};
	const receiving = (receivesDefaultAccess: boolean): StubReply => ({
		status: 200,
		body: envelope({
			companyMembershipId: "m-1",
			receivesDefaultAccess,
			receivingSince: receivesDefaultAccess ? "2026-11-18T02:14:00Z" : null,
		}),
	});
	const kitchenEntry = async (): Promise<string> => {
		const access = await screen.findByRole("region", { name: "Access" });
		let entry = "";
		await waitFor(() => {
			entry =
				within(access)
					.getAllByRole("listitem")
					.map((item) => item.textContent ?? "")
					.find((text) => text.startsWith("Orchard › Kitchen")) ?? "";
			expect(entry).not.toBe("");
		});
		return entry;
	};

	it("shows the defaults that reach someone receiving default access, named as defaults", async () => {
		stubApi({
			...routes(),
			[DEFAULTS]: { status: 200, body: envelope([companyDefault]) },
			[RECIPIENT]: receiving(true),
		});
		await open();

		await waitFor(async () => {
			expect(await kitchenEntry()).toContain("Supervisor (company default)");
		});
	});

	it("shows no defaults for someone who doesn't receive default access", async () => {
		stubApi({
			...routes(),
			[DEFAULTS]: { status: 200, body: envelope([companyDefault]) },
			[RECIPIENT]: receiving(false),
		});
		await open();

		expect(await kitchenEntry()).not.toContain("company default");
	});
});

describe("Who may edit a person", () => {
	it("is anyone granted company-wide, from the profile and the list", async () => {
		stubApi(routes());
		await open("/people");

		const table = await screen.findByRole("table", { name: "People" });
		expect(
			await within(table).findByRole("link", { name: "Edit Kent Chua" })
		).toHaveAttribute("href", "/people/m-1?edit=true");
		expect(
			within(table).getByRole("link", { name: "Edit Wei Jun" })
		).toBeVisible();
		expect(
			within(table).getByRole("link", { name: "View Wei Jun" })
		).toHaveAttribute("href", "/people/m-2");
		expect(
			within(table).getByRole("link", { name: "Kent Chua" })
		).toHaveAttribute("href", "/people/m-1");
	});

	it("is someone granted at the person's department, only for the people there", async () => {
		stubApi(routes(kitchenHolder()));
		await open("/people");

		const table = await screen.findByRole("table", { name: "People" });
		await within(table).findByRole("link", { name: "View Wei Jun" });
		expect(
			within(table).getByRole("link", { name: "Edit Kent Chua" })
		).toBeVisible();
		expect(
			within(table).queryByRole("link", { name: "Edit Wei Jun" })
		).not.toBeInTheDocument();
	});

	it("follows update, not read: reading everyone does not make every row editable (A03)", async () => {
		stubApi(
			routes(
				workspaceReply(
					["member_profile:read", "job_title:read"],
					["member_profile:update"]
				)
			)
		);
		await open("/people");

		const table = await screen.findByRole("table", { name: "People" });
		await within(table).findByRole("link", { name: "View Wei Jun" });
		expect(
			within(table).getByRole("link", { name: "Edit Kent Chua" })
		).toBeVisible();
		expect(
			within(table).queryByRole("link", { name: "Edit Wei Jun" })
		).not.toBeInTheDocument();
	});

	it("is, for a person without a department, only someone granted company-wide", async () => {
		const unfiled = {
			branchId: null,
			branchName: null,
			departmentId: null,
			departmentName: null,
		};
		stubApi({
			...routes(kitchenHolder(), kent(unfiled)),
			[`GET ${COMPANY}/member-profiles`]: page([kent(unfiled)]),
		});
		await open("/people");

		const table = await screen.findByRole("table", { name: "People" });
		await within(table).findByRole("link", { name: "View Kent Chua" });
		expect(
			within(table).queryByRole("link", { name: "Edit Kent Chua" })
		).not.toBeInTheDocument();
	});

	it("is nobody without the key: no edit, no menu, and a link to edit opens the profile read-only", async () => {
		stubApi(routes(workspaceReply(["member_profile:read"])));
		await open("/people/m-1?edit=true");

		await screen.findByRole("heading", { level: 1, name: "Kent Chua" });
		expect(
			screen.queryByRole("link", { name: "Edit profile" })
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: /More actions/ })
		).not.toBeInTheDocument();
		expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
	});
});

describe("Editing a person", () => {
	it("saves other details while leaving an unassigned person without a department", async () => {
		const user = userEvent.setup();
		const { calls } = await openEditing(
			routes(
				workspaceReply(ALL),
				kent({
					branchId: null,
					branchName: null,
					departmentId: null,
					departmentName: null,
					jobTitleId: null,
					jobTitleName: null,
				})
			)
		);
		await choose(user, /^Employment type/, "Contract");
		await save(user);
		await screen.findByText("Changes to Kent Chua were saved.");
		expect(sent(calls, `PUT ${PROFILE}`)).toEqual([
			{
				...kentBody,
				departmentId: null,
				jobTitleId: null,
				employmentType: "CONTRACT",
			},
		]);
	});
	it("allows clearing the optional department and saves without a job title", async () => {
		const user = userEvent.setup();
		const { calls } = await openEditing();

		await waitFor(() => {
			expect(button(/^Department/)).toBeEnabled();
		});
		await choose(user, /^Department/, "No department yet");
		await save(user);

		await screen.findByText("Changes to Kent Chua were saved.");
		expect(sent(calls, `PUT ${PROFILE}`)).toEqual([
			{ ...kentBody, departmentId: null, jobTitleId: null },
		]);
	});

	it("opens from Edit profile, linkable, with every field filled in and the employee ID fixed", async () => {
		const user = userEvent.setup();
		stubApi(routes());
		const opened = await open();

		await user.click(await screen.findByRole("link", { name: "Edit profile" }));

		expect(
			await screen.findByRole("textbox", { name: "Full name" })
		).toHaveValue("Kent Chua");
		expect(opened.router.state.location.search).toEqual({ edit: true });
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
			"Kent Chua"
		);
		expect(textbox("Employee ID")).toHaveValue("EMP-10392");
		expect(textbox("Employee ID")).toBeDisabled();
		expect(button(/^Date of birth/)).toHaveTextContent("22 Mar 1987");
		expect(button(/^Country code/)).toHaveTextContent("+65");
		expect(textbox("Phone number")).toHaveValue("83247931");
		expect(button(/^Employment type/)).toHaveTextContent("Full-time");
		expect(button(/^Hire date/)).toHaveTextContent("15 Jan 2024");
		expect(button(/^Probation end date/)).toHaveTextContent("Select date");
		expect(button(/^Employment status/)).toHaveTextContent("Active");
		expect(button(/^Department/)).toHaveTextContent("Orchard › Kitchen");
		await waitFor(() => {
			expect(button(/^Job title/)).toHaveTextContent("Pastry chef");
		});
		expect(button(/^Manager/)).toHaveTextContent("Faris Ahmad");
		expect(button(/^Access role/)).toHaveTextContent("Supervisor");
		expect(screen.getByText("Also holds elsewhere: Admin.")).toBeVisible();
	});

	it("names the employment terms row as a group, which its label can name though it is no field", async () => {
		stubApi(routes(workspaceReply([...ALL, "member_employment_terms:read"])));
		await open("/people/m-1?edit=true");

		expect(
			await screen.findByRole("group", { name: "Employment terms" })
		).toBeInTheDocument();
	});

	it("shows no developer's comment beside the employment terms row", async () => {
		stubApi(routes(workspaceReply([...ALL, "member_employment_terms:read"])));
		await open("/people/m-1?edit=true");

		await screen.findByRole("group", { name: "Employment terms" });
		expect(screen.queryByText(/Not a form control/)).not.toBeInTheDocument();
	});

	it("keeps the email address once they've logged in, and lets it be corrected before", async () => {
		stubApi(routes());
		await open("/people/m-1?edit=true");

		const email = await screen.findByRole("textbox", { name: "Email address" });
		expect(email).toBeDisabled();
		expect(email).toHaveAccessibleDescription(
			"They’ve already logged in, so their email address can’t be changed."
		);
	});

	it("lets the email address be corrected while the invitation is pending", async () => {
		const user = userEvent.setup();
		const { calls } = await openEditing(
			routes(workspaceReply(ALL), kent({ invitationPending: true }))
		);

		const email = textbox("Email address");
		expect(email).toBeEnabled();
		await user.clear(email);
		await user.type(email, "kent@company.com");
		await save(user);

		await screen.findByText("Changes to Kent Chua were saved.");
		expect(sent(calls, `PUT ${PROFILE}`)).toEqual([
			{ ...kentBody, email: "kent@company.com" },
		]);
	});

	it("saves a typical edit to the person's address for someone granted company-wide, and shows the saved profile", async () => {
		const user = userEvent.setup();
		const { opened, calls } = await openEditing();

		await user.clear(textbox("Full name"));
		await user.type(textbox("Full name"), " Kent Tan ");
		await choose(user, /^Employment type/, "Contract");
		await choose(user, /^Employment status/, "Inactive");
		await save(user);

		expect(
			await screen.findByText("Changes to Kent Tan were saved.")
		).toHaveAttribute("role", "status");
		expect(opened.router.state.location.search).toEqual({});
		expect(
			screen.getByRole("heading", { level: 1, name: "Kent Tan" })
		).toBeVisible();
		expect(sent(calls, `PUT ${PROFILE}`)).toEqual([
			{
				...kentBody,
				displayName: "Kent Tan",
				employmentType: "CONTRACT",
				status: "INACTIVE",
			},
		]);
		// The role was left as it was.
		expect(sent(calls, ASSIGN)).toEqual([]);
		expect(sent(calls, REVOKE)).toEqual([]);
	});

	it("files a person who has no department in the one chosen", async () => {
		const user = userEvent.setup();
		const { calls } = await openEditing(
			routes(
				workspaceReply(ALL.filter((key) => !key.startsWith("access_role"))),
				kent({
					branchId: null,
					branchName: null,
					departmentId: null,
					departmentName: null,
					jobTitleId: null,
					jobTitleName: null,
				})
			)
		);

		// Granted company-wide, they may file them in any active department.
		await waitFor(() => {
			expect(button(/^Department/)).toBeEnabled();
		});
		await user.click(button(/^Department/));
		expect(
			(await screen.findAllByRole("option")).map((option) => option.textContent)
		).toEqual(["No department yet", "Orchard › Bar", "Orchard › Kitchen"]);
		await user.keyboard("{Escape}");
		await moveToBar(user);
		await save(user);

		await screen.findByText("Changes to Kent Chua were saved.");
		expect(sent(calls, `PUT ${PROFILE}`)).toEqual([
			{ ...kentBody, departmentId: "d-2", jobTitleId: null },
		]);
	});

	it("offers to leave a person without a department", async () => {
		const user = userEvent.setup();
		await openEditing();

		await waitFor(() => {
			expect(button(/^Department/)).toBeEnabled();
		});
		await user.click(button(/^Department/));
		expect(
			(await screen.findAllByRole("option")).map((option) => option.textContent)
		).toEqual(["No department yet", "Orchard › Bar", "Orchard › Kitchen"]);
	});

	it("saves the same way for someone granted only at the department, who can't move people elsewhere", async () => {
		const user = userEvent.setup();
		const { calls } = await openEditing(routes(kitchenHolder()));

		await waitFor(() => {
			expect(button(/^Department/)).toBeEnabled();
		});
		await user.click(button(/^Department/));
		expect(
			(await screen.findAllByRole("option")).map((option) => option.textContent)
		).toEqual(["Orchard › Kitchen"]);
		await user.keyboard("{Escape}");
		// Without the keys for them, the manager and system role are left out.
		expect(screen.queryByText("Access role")).not.toBeInTheDocument();
		await choose(user, /^Employment type/, "Contract");
		await save(user);

		await screen.findByText("Changes to Kent Chua were saved.");
		expect(sent(calls, `PUT ${PROFILE}`)).toEqual([
			{ ...kentBody, employmentType: "CONTRACT" },
		]);
	});

	it("returns to the profile on cancel, asking first only if something changed", async () => {
		const user = userEvent.setup();
		const { opened, calls } = await openEditing();
		expect(
			screen.queryByRole("checkbox", { name: "Send an invitation now" })
		).not.toBeInTheDocument();

		await user.click(button("Cancel"));
		await waitFor(() => {
			expect(opened.router.state.location.search).toEqual({});
		});
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

		await user.click(await screen.findByRole("link", { name: "Edit profile" }));
		await user.type(
			await screen.findByRole("textbox", { name: "Full name" }),
			"x"
		);
		await user.click(button("Cancel"));
		const dialog = await screen.findByRole("dialog", {
			name: "Discard your changes?",
		});
		expect(dialog).toHaveTextContent(
			"Your changes to Kent Chua won’t be saved."
		);
		await user.click(
			within(dialog).getByRole("button", { name: "Keep editing" })
		);
		expect(textbox("Full name")).toHaveValue("Kent Chuax");

		await user.click(button("Cancel"));
		await user.click(
			await screen.findByRole("button", { name: "Discard changes" })
		);
		await waitFor(() => {
			expect(opened.router.state.location.search).toEqual({});
		});
		expect(
			await screen.findByRole("heading", { level: 1, name: "Kent Chua" })
		).toBeVisible();
		expect(sent(calls, `PUT ${PROFILE}`)).toEqual([]);
	});

	it.each([
		[
			problemReply(409, "EMAIL_CHANGE_NOT_ALLOWED"),
			"They’ve already logged in, so their email address can’t be changed.",
			(): HTMLElement => textbox("Email address"),
		],
		[
			problemReply(409, "IDENTITY_SHARED_ACROSS_COMPANIES"),
			"This name can’t be changed here because they also belong to another company.",
			(): HTMLElement => textbox("Full name"),
		],
		[
			problemReply(409, "CANNOT_DEACTIVATE_SELF"),
			"You can’t deactivate yourself.",
			(): HTMLElement => button(/^Employment status/),
		],
		[
			problemReply(409, "SYSTEM_OWNER_CANNOT_BE_DEACTIVATED"),
			"The System Owner can’t be deactivated.",
			(): HTMLElement => button(/^Employment status/),
		],
		[
			problemReply(400, "REPORTS_TO_SELF"),
			"They can’t be their own manager. Choose someone else.",
			(): HTMLElement => button(/^Manager/),
		],
	])("places a refusal on its field: %j", async (reply, message, field) => {
		const user = userEvent.setup();
		await openEditing({
			...routes(workspaceReply(ALL), kent({ invitationPending: true })),
			[`PUT ${PROFILE}`]: reply,
		});

		await save(user);

		await waitFor(() => {
			expect(field()).toHaveAccessibleDescription(message);
		});
		expect(field()).toHaveFocus();
		expect(screen.queryByText(/API says/)).not.toBeInTheDocument();
	});

	it.each([
		[
			problemReply(403, "AUTHORIZATION_DENIED"),
			"You don’t have permission to move people to this department.",
		],
		[
			problemReply(400, "INVALID_DEPARTMENT_MEMBER"),
			"They’re inactive. Reactivate them before moving them to another department.",
		],
	])(
		"places a refusal of a move on the department: %j",
		async (reply, message) => {
			const user = userEvent.setup();
			await openEditing({ ...routes(), [`PUT ${PROFILE}`]: reply });

			await moveToBar(user);
			await save(user);

			await waitFor(() => {
				expect(button(/^Department/)).toHaveAccessibleDescription(message);
			});
		}
	);

	it.each([
		[
			problemReply(404, "MEMBER_PROFILE_NOT_FOUND"),
			"This person is no longer available.",
		],
		[problemReply(429, "RATE_LIMITED"), "Too many attempts. Try again later."],
		[
			problemReply(502, "INVITATION_NOT_DELIVERED"),
			"We couldn’t send the invitation email. Try again.",
		],
		[
			problemReply(500, "INTERNAL_ERROR"),
			"We couldn’t save the changes. Try again.",
		],
	])(
		"explains any other refusal above the form: %j",
		async (reply, message) => {
			const user = userEvent.setup();
			await openEditing({ ...routes(), [`PUT ${PROFILE}`]: reply });

			await save(user);

			const alert = await screen.findByText(message);
			expect(alert).toHaveAttribute("role", "alert");
			await waitFor(() => {
				expect(alert).toHaveFocus();
			});
		}
	);

	it("keeps showing a pending invitation after a save whose answer doesn't say", async () => {
		const user = userEvent.setup();
		await openEditing({
			...routes(workspaceReply(ALL), kent({ invitationPending: true })),
			// The answer leaves the invitation null when the email wasn't changed.
			[`PUT ${PROFILE}`]: (call) => ({
				status: 200,
				body: envelope({
					...kent(),
					...(call.body as object),
					invitationPending: null,
				}),
			}),
		});

		await save(user);

		await screen.findByText("Changes to Kent Chua were saved.");
		expect(screen.getByText("Invited")).toBeVisible();
	});

	it("explains a refusal of permission and reloads the workspace", async () => {
		const user = userEvent.setup();
		const { calls } = await openEditing({
			...routes(),
			[`PUT ${PROFILE}`]: problemReply(403, "AUTHORIZATION_DENIED"),
		});

		await save(user);

		expect(
			await screen.findByText(
				"You no longer have permission to edit this person."
			)
		).toHaveAttribute("role", "alert");
		await waitFor(() => {
			expect(sent(calls, WORKSPACE).length).toBeGreaterThan(1);
		});
	});
});

describe("Changing a person's access role", () => {
	it.each([
		["Orchard", `${COMPANY}/branches/b-1/access-role-assignments`],
		["Whole company", `${COMPANY}/access-role-assignments`],
	])("assigns a role at %s without a department", async (target, path) => {
		const user = userEvent.setup();
		const { calls } = await openEditing({
			...routes(
				workspaceReply(ALL),
				kent({
					branchId: null,
					branchName: null,
					departmentId: null,
					departmentName: null,
					jobTitleId: null,
					jobTitleName: null,
				})
			),
			[`GET ${COMPANY}/access-role-assignments`]: {
				status: 200,
				body: envelope([]),
			},
			[`POST ${path}`]: { status: 201 },
		});
		await choose(user, /^Applies to/, target);
		await choose(user, /^Access role/, "Manager");
		await save(user);
		await screen.findByText("Changes to Kent Chua were saved.");
		expect(sent(calls, `PUT ${PROFILE}`)).toEqual([
			{ ...kentBody, departmentId: null, jobTitleId: null },
		]);
		expect(sent(calls, `POST ${path}`)).toEqual([
			{ companyMembershipId: "m-1", accessRoleId: "r-2" },
		]);
		expect(sent(calls, REVOKE)).toEqual([]);
	});

	it("shows the access role read-only, saying who can change it, to someone who may read roles but not give them", async () => {
		await openEditing(
			routes(workspaceReply(ALL.filter((key) => key !== "access_role:assign")))
		);

		await waitFor(() => {
			expect(textbox("Access role")).toHaveValue("Supervisor, Admin");
		});
		expect(textbox("Access role")).toBeDisabled();
		expect(
			screen.getByText(
				"Only the System Owner or a System Admin can change access roles and where they apply."
			)
		).toBeVisible();
		expect(
			screen.queryByRole("button", { name: /^Applies to/ })
		).not.toBeInTheDocument();
	});

	it("loads a branch assignment without a department and preserves it on an ordinary save", async () => {
		const user = userEvent.setup();
		const { calls } = await openEditing({
			...routes(
				workspaceReply(ALL),
				kent({
					branchId: null,
					branchName: null,
					departmentId: null,
					departmentName: null,
					jobTitleId: null,
					jobTitleName: null,
				})
			),
			[`GET ${COMPANY}/access-role-assignments`]: {
				status: 200,
				body: envelope([
					{
						accessRoleAssignmentId: "a-1",
						accessRoleId: "r-2",
						status: "ACTIVE",
						branchId: "b-1",
						departmentId: null,
					},
				]),
			},
		});
		expect(button(/^Applies to/)).toHaveTextContent("Orchard");
		expect(button(/^Access role/)).toHaveTextContent("Manager");
		await save(user);
		await screen.findByText("Changes to Kent Chua were saved.");
		expect(
			calls.filter(
				(call) =>
					call.method !== "GET" && call.path.includes("access-role-assignments")
			)
		).toEqual([]);
	});

	it("replaces the role at their department after the profile is saved, leaving roles elsewhere alone", async () => {
		const user = userEvent.setup();
		const { calls } = await openEditing();

		await choose(user, /^Access role/, "Manager");
		await save(user);

		await screen.findByText("Changes to Kent Chua were saved.");
		expect(
			calls
				.filter(
					(call) => call.method !== "GET" && call.path.startsWith(COMPANY)
				)
				.map((call) => `${call.method} ${call.path}`)
		).toEqual([`PUT ${PROFILE}`, ASSIGN, REVOKE]);
		expect(sent(calls, ASSIGN)).toEqual([
			{ companyMembershipId: "m-1", accessRoleId: "r-2" },
		]);
	});

	it("preserves the role target when the person moves to a new department", async () => {
		const user = userEvent.setup();
		const { calls } = await openEditing();

		await moveToBar(user);
		await save(user);

		await screen.findByText("Changes to Kent Chua were saved.");
		expect(sent(calls, `PUT ${PROFILE}`)).toEqual([
			{ ...kentBody, departmentId: "d-2", jobTitleId: null },
		]);
		expect(sent(calls, ASSIGN_IN_BAR)).toEqual([]);
		expect(sent(calls, REVOKE)).toEqual([]);
	});

	it("says the profile was saved when only the role couldn't be changed, and keeps the old role", async () => {
		const user = userEvent.setup();
		const { calls } = await openEditing({
			...routes(),
			[ASSIGN]: problemReply(409, "ACCESS_ROLE_INACTIVE"),
		});

		await choose(user, /^Access role/, "Manager");
		await save(user);

		expect(
			await screen.findByText(
				"Changes to Kent Chua were saved, but their access role wasn’t changed. Change it from Settings, under Access roles."
			)
		).toHaveAttribute("role", "status");
		expect(sent(calls, REVOKE)).toEqual([]);
	});
});

describe("Deactivating, reactivating and re-inviting", () => {
	it("deactivates after saying what it does, sending only the status changed", async () => {
		const user = userEvent.setup();
		const calls = stubApi(routes());
		await open();

		await user.click(
			await screen.findByRole("button", { name: "More actions for Kent Chua" })
		);
		expect(
			screen.getAllByRole("menuitem").map((item) => item.textContent)
		).toEqual(["Deactivate"]);
		await user.click(screen.getByRole("menuitem", { name: "Deactivate" }));
		const dialog = await screen.findByRole("dialog", {
			name: "Deactivate Kent Chua?",
		});
		expect(dialog).toHaveTextContent(
			"Kent Chua will lose access to Horaion immediately and won’t be able to log in until they’re reactivated."
		);
		await user.click(
			within(dialog).getByRole("button", { name: "Deactivate" })
		);

		expect(
			await screen.findByText(
				"Kent Chua was deactivated and can no longer log in."
			)
		).toHaveAttribute("role", "status");
		expect(sent(calls, `PUT ${PROFILE}`)).toEqual([
			{ ...kentBody, status: "INACTIVE" },
		]);
		// The header's badge comes first.
		expect(screen.getAllByText("Inactive")[0]).toHaveClass("bg-neutral-400");
	});

	it("reactivates an inactive person for someone granted at their department", async () => {
		const user = userEvent.setup();
		const calls = stubApi(
			routes(kitchenHolder(), kent({ status: "INACTIVE" }))
		);
		await open();

		await user.click(
			await screen.findByRole("button", { name: "More actions for Kent Chua" })
		);
		await user.click(screen.getByRole("menuitem", { name: "Reactivate" }));
		await user.click(
			within(
				await screen.findByRole("dialog", { name: "Reactivate Kent Chua?" })
			).getByRole("button", { name: "Reactivate" })
		);

		await screen.findByText("Kent Chua was reactivated and can log in again.");
		expect(sent(calls, `PUT ${PROFILE}`)).toEqual([
			{ ...kentBody, status: "ACTIVE" },
		]);
	});

	it("explains a refused deactivation in the dialog", async () => {
		const user = userEvent.setup();
		stubApi({
			...routes(),
			[`PUT ${PROFILE}`]: problemReply(
				409,
				"SYSTEM_OWNER_CANNOT_BE_DEACTIVATED"
			),
		});
		await open();

		await user.click(
			await screen.findByRole("button", { name: "More actions for Kent Chua" })
		);
		await user.click(screen.getByRole("menuitem", { name: "Deactivate" }));
		const dialog = await screen.findByRole("dialog");
		await user.click(
			within(dialog).getByRole("button", { name: "Deactivate" })
		);

		expect(
			await within(dialog).findByText("The System Owner can’t be deactivated.")
		).toHaveAttribute("role", "alert");
	});

	it("offers the actions for a person without a department to someone granted company-wide", async () => {
		const user = userEvent.setup();
		const unfiled = kent({
			branchId: null,
			branchName: null,
			departmentId: null,
			departmentName: null,
			invitationPending: true,
		});
		const calls = stubApi(routes(workspaceReply(ALL), unfiled));
		await open();

		await screen.findByRole("link", { name: "Edit profile" });
		await user.click(
			screen.getByRole("button", { name: "More actions for Kent Chua" })
		);
		expect(
			screen.getAllByRole("menuitem").map((item) => item.textContent)
		).toEqual(["Deactivate", "Resend invitation"]);
		await user.click(
			screen.getByRole("menuitem", { name: "Resend invitation" })
		);
		await user.click(
			within(await screen.findByRole("dialog")).getByRole("button", {
				name: "Resend invitation",
			})
		);

		await screen.findByText(
			"We’ve emailed Kent Chua a new invitation to log in."
		);
		expect(sent(calls, `POST ${PROFILE}/invitation`)).toHaveLength(1);
	});

	it("offers nothing for a person without a department to someone granted only at a department", async () => {
		stubApi(
			routes(
				workspaceReply(
					["member_profile:read"],
					["member_profile:read", "member_profile:update"]
				),
				kent({
					branchId: null,
					branchName: null,
					departmentId: null,
					departmentName: null,
					invitationPending: true,
				})
			)
		);
		await open();

		await screen.findByRole("heading", { level: 1, name: "Kent Chua" });
		expect(
			screen.queryByRole("link", { name: "Edit profile" })
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: /More actions/ })
		).not.toBeInTheDocument();
	});

	it("never offers to deactivate yourself", async () => {
		stubApi({
			...routes(workspaceReply(ALL), kent({ membershipId: "m-c-1" })),
			[`GET ${COMPANY}/member-profiles/m-c-1`]: {
				status: 200,
				body: envelope(kent({ membershipId: "m-c-1" })),
			},
		});
		await open("/people/m-c-1");

		await screen.findByRole("link", { name: "Edit profile" });
		expect(
			screen.queryByRole("button", { name: /More actions/ })
		).not.toBeInTheDocument();
	});

	it("resends the invitation only while it is pending", async () => {
		const user = userEvent.setup();
		const calls = stubApi(
			routes(workspaceReply(ALL), kent({ invitationPending: true }))
		);
		await open();

		await user.click(
			await screen.findByRole("button", { name: "More actions for Kent Chua" })
		);
		await user.click(
			screen.getByRole("menuitem", { name: "Resend invitation" })
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Resend the invitation to Kent Chua?",
		});
		expect(dialog).toHaveTextContent(
			"We’ll email a new invitation to log in to kent.chua@company.com."
		);
		await user.click(
			within(dialog).getByRole("button", { name: "Resend invitation" })
		);

		await screen.findByText(
			"We’ve emailed Kent Chua a new invitation to log in."
		);
		expect(sent(calls, `POST ${PROFILE}/invitation`)).toHaveLength(1);
	});

	it.each([
		[
			problemReply(409, "INVITATION_NOT_PENDING"),
			"They’ve already logged in, so there’s no invitation to resend.",
		],
		[
			problemReply(502, "INVITATION_NOT_DELIVERED"),
			"We couldn’t send the invitation email. Try again.",
		],
	])("explains a refused resend in the dialog: %j", async (reply, message) => {
		const user = userEvent.setup();
		stubApi({
			...routes(workspaceReply(ALL), kent({ invitationPending: true })),
			[`POST ${PROFILE}/invitation`]: reply,
		});
		await open();

		await user.click(
			await screen.findByRole("button", { name: "More actions for Kent Chua" })
		);
		await user.click(
			screen.getByRole("menuitem", { name: "Resend invitation" })
		);
		const dialog = await screen.findByRole("dialog");
		await user.click(
			within(dialog).getByRole("button", { name: "Resend invitation" })
		);

		expect(await within(dialog).findByText(message)).toHaveAttribute(
			"role",
			"alert"
		);
	});
});
