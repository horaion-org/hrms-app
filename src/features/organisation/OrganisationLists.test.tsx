import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { afterFocusReturns } from "@/common/testing/afterFocusReturns";
import {
	companyWideWorkspace,
	effectiveWorkspace,
} from "@/common/testing/effectiveWorkspace";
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
import es from "@/assets/locales/es/translations.json";
import { authTestI18n } from "@/features/auth/testingI18n";
import { endSession } from "@/features/auth/session";
import { renderAuthApp } from "@/features/auth/testing";
import { QueryClient } from "@tanstack/react-query";
import { queryClient as appQueryClient } from "@/common/query-client";

const REFRESH = "POST /api/v1/public/sessions/refreshes";
const ME = "GET /api/v1/me";
const WORKSPACE = "GET /api/v1/me/workspace";
const BRANCHES = "GET /api/v1/companies/c-1/branches";
const DEPARTMENTS = "GET /api/v1/companies/c-1/departments";
const ACCESS_ROLES = "GET /api/v1/companies/c-1/access-roles";
const JOB_TITLES = "GET /api/v1/companies/c-1/job-titles";
const EVERY_PERMISSION = [
	"branch:read",
	"branch:update",
	"department:read",
	"department:update",
	"access_role:read",
	"access_role:update",
	"job_title:read",
];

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

const open = async (entry: string): Promise<OpenedApp> => {
	app = await openApp(entry);
	renderAuthApp(app);
	return app;
};

const workspaceReply = (permissions: Array<string>): StubReply => ({
	status: 200,
	body: envelope(companyWideWorkspace(permissions)),
});

/** A workspace granting nothing at the company and `permissions` only at department d-1 of branch b-1. */
const departmentScopedWorkspaceReply = (
	permissions: Array<string>
): StubReply => ({
	status: 200,
	body: envelope(
		effectiveWorkspace({
			companies: [
				{
					uuid: "c-1",
					name: "Company c-1",
					permissions: [],
					branches: [
						{
							uuid: "b-1",
							name: "Orchard",
							status: "ACTIVE",
							country: "SG",
							permissions: [],
							departments: [
								{ uuid: "d-1", name: "Kitchen", status: "ACTIVE", permissions },
							],
						},
					],
				},
			],
		})
	),
});

const pageReply = (
	content: Array<Record<string, unknown>>,
	totalElements = content.length
): StubReply => ({
	status: 200,
	body: envelope({ content, page: { totalElements } }),
});

/** 06:00 UTC: the local date is 4 Nov 2026 anywhere from UTC-6 to UTC+17, so the tests need no fixed zone. */
const CREATED_AT = "2026-11-04T06:00:00Z";

/** The Created cell's date, checked to be a `<time>` carrying the exact instant and its full text on hover. */
const expectCreatedCell = (table: HTMLElement): void => {
	// The Created column's cell; on phones the name's line repeats the date as plain text.
	const [onLine, created] = within(table).getAllByText("4 Nov 2026");
	expect(onLine?.closest("td")).not.toHaveClass("hidden");
	expect(created?.tagName).toBe("TIME");
	expect(created).toHaveAttribute("datetime", CREATED_AT);
	expect(created?.getAttribute("title")).toMatch(/2026/);
	expect(created?.closest("td")).toHaveClass("hidden", "md:table-cell");
	expect(
		within(table).getByRole("columnheader", { name: /Created/ })
	).toHaveClass("hidden", "md:table-cell");
};

const branch = (
	branchId: string,
	name: string,
	status = "ACTIVE"
): Record<string, unknown> => ({
	branchId,
	companyId: "c-1",
	name,
	code: "SG-ORC-01",
	city: "Singapore",
	country: "SG",
	timeZone: "Asia/Singapore",
	status,
	headMembershipIds: [],
	createdAt: CREATED_AT,
});

const jobTitle = (
	jobTitleId: string,
	name: string,
	overrides: Record<string, unknown> = {}
): Record<string, unknown> => ({
	jobTitleId,
	companyId: "c-1",
	branchId: "b-1",
	branchName: "Orchard",
	departmentId: "d-1",
	departmentName: "Kitchen",
	name,
	description: null,
	status: "ACTIVE",
	holderCount: 0,
	grade: null,
	createdAt: CREATED_AT,
	...overrides,
});

const department = (
	departmentId: string,
	name: string,
	status = "ACTIVE"
): Record<string, unknown> => ({
	departmentId,
	branchId: "b-1",
	branchName: "Orchard",
	companyId: "c-1",
	name,
	status,
	headMembershipIds: [],
	createdAt: CREATED_AT,
});

const baseRoutes = (
	permissions = EVERY_PERMISSION
): Record<string, StubReply> => ({
	[REFRESH]: accessPassReply(),
	[ME]: currentUserReply(),
	[WORKSPACE]: workspaceReply(permissions),
});

const bodyRows = (table: HTMLElement): Array<HTMLElement> =>
	within(table).getAllByRole("row").slice(1);

/** Phones keep the selection, the name and the actions; Status joins from `sm` and every other column from `md`. */
const expectPhoneColumns = (table: HTMLElement, name: string): void => {
	const kept = ["Select all", name, "Actions"];
	const headers = within(table).getAllByRole("columnheader");
	const cells = within(bodyRows(table)[0] as HTMLElement).getAllByRole("cell");
	headers.forEach((header, index) => {
		const breakpoint = header.textContent === "Status" ? "sm" : "md";
		for (const cell of [header, cells[index]]) {
			if (kept.includes(header.textContent ?? ""))
				expect(cell).not.toHaveClass("hidden");
			else expect(cell).toHaveClass("hidden", `${breakpoint}:table-cell`);
		}
	});
};

const searchesOf = (
	calls: Array<{ path: string; search: string }>,
	path: string
): Array<string> =>
	calls.filter((call) => call.path === path).map((call) => call.search);

describe("Branches", () => {
	it.each([
		["en", "Singapore", "Country"],
		["es", "Singapur", "País"],
	])(
		"localizes countries in %s with raw fallback and no country sort",
		async (language, label, header) => {
			authTestI18n.addResourceBundle("es", "translation", es);
			await authTestI18n.changeLanguage(language);
			try {
				stubApi({
					...baseRoutes(),
					[BRANCHES]: pageReply([
						{ ...branch("b-1", "Orchard"), city: "Central" },
						{ ...branch("b-2", "Unknown"), city: "Central", country: "QQ" },
					]),
				});
				await open("/organisation/branches");
				const table = await screen.findByRole("table");
				expect(
					await within(table).findByRole("cell", { name: label })
				).toBeVisible();
				expect(within(table).getByRole("cell", { name: "QQ" })).toBeVisible();
				expect(
					within(
						within(table).getByRole("columnheader", { name: header })
					).queryByRole("button")
				).not.toBeInTheDocument();
			} finally {
				await authTestI18n.changeLanguage("en");
			}
		}
	);
	it("lists the company's branches sorted by name on the server", async () => {
		const calls = stubApi({
			...baseRoutes(),
			[BRANCHES]: pageReply([
				branch("b-1", "Main Branch"),
				branch("b-2", "Orchard", "INACTIVE"),
			]),
		});
		await open("/organisation/branches");

		expect(
			await screen.findByRole("heading", { level: 1, name: "Branches" })
		).toBeVisible();
		expect(
			screen.getByText("Create and manage organisation branches.")
		).toBeVisible();
		const table = await screen.findByRole("table", { name: "Branches" });
		await within(table).findByText("Main Branch");
		expect(
			within(table)
				.getAllByRole("columnheader")
				.map((header) => header.textContent)
		).toEqual([
			"Select all",
			"Branch name",
			"Code",
			"City",
			"Country",
			"Status",
			"Created",
			"Actions",
		]);
		expectPhoneColumns(table, "Branch name");
		expect(
			within(bodyRows(table)[0] as HTMLElement).getByRole("cell", {
				name: "SG-ORC-01",
			})
		).toBeVisible();
		// The name leads its cell; the hidden columns' line follows it.
		expect(
			bodyRows(table).map(
				(row) => within(row).getAllByRole("cell")[1]?.firstChild?.textContent
			)
		).toEqual(["Main Branch", "Orchard"]);
		const statusCell = (row: number, status: string): HTMLElement =>
			within(bodyRows(table)[row] as HTMLElement).getByRole("cell", {
				name: status,
			});
		expect(within(statusCell(0, "Active")).getByText("Active")).toHaveClass(
			"bg-success-100"
		);
		expect(within(statusCell(1, "Inactive")).getByText("Inactive")).toHaveClass(
			"bg-neutral-400"
		);
		expect(
			screen.getByRole("checkbox", { name: "Select Orchard" })
		).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Edit Orchard" })).toBeEnabled();
		expect(
			screen.getByRole("searchbox", { name: "Search branch" })
		).toBeVisible();
		expect(
			screen.queryByRole("button", { name: "Create branch" })
		).not.toBeInTheDocument();
		expect(searchesOf(calls, "/api/v1/companies/c-1/branches")).toEqual([
			"size=100&sort=name%2Casc",
		]);
	});

	it("shows when each branch was created and sorts by it on the server", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			...baseRoutes(),
			[BRANCHES]: pageReply([branch("b-1", "Main Branch")]),
		});
		await open("/organisation/branches");
		const table = await screen.findByRole("table", { name: "Branches" });
		await within(table).findByText("Main Branch");

		expectCreatedCell(table);
		await user.click(screen.getByRole("button", { name: "Sort by Created" }));
		await waitFor(() => {
			expect(searchesOf(calls, "/api/v1/companies/c-1/branches")).toEqual([
				"size=100&sort=name%2Casc",
				"size=100&sort=createdAt%2Casc",
			]);
		});
	});

	it("sorts codes on the server and searches loaded rows by code without another request", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			...baseRoutes(),
			[BRANCHES]: pageReply([
				{ ...branch("b-1", "Main Branch"), code: "MAIN" },
				branch("b-2", "Orchard"),
			]),
		});
		await open("/organisation/branches");
		const table = await screen.findByRole("table", { name: "Branches" });
		await within(table).findByText("Orchard");
		await user.click(screen.getByRole("button", { name: "Sort by Code" }));
		await waitFor(() => {
			expect(searchesOf(calls, "/api/v1/companies/c-1/branches")).toEqual([
				"size=100&sort=name%2Casc",
				"size=100&sort=code%2Casc",
			]);
		});
		await user.click(screen.getByRole("button", { name: "Sort by Code" }));
		await waitFor(() => {
			expect(searchesOf(calls, "/api/v1/companies/c-1/branches")).toHaveLength(
				3
			);
		});
		expect(searchesOf(calls, "/api/v1/companies/c-1/branches")[2]).toBe(
			"size=100&sort=code%2Cdesc"
		);
		await user.type(
			screen.getByRole("searchbox", { name: "Search branch" }),
			"  sg-orc "
		);
		expect(bodyRows(table)).toHaveLength(1);
		expect(within(table).getByText("Orchard")).toBeVisible();
		expect(within(table).queryByText("Main Branch")).not.toBeInTheDocument();
		expect(searchesOf(calls, "/api/v1/companies/c-1/branches")).toHaveLength(3);
	});

	it("shows City after Code, sorts it on the server and never searches by city", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			...baseRoutes(),
			[BRANCHES]: pageReply([branch("b-1", "Orchard")]),
		});
		await open("/organisation/branches");
		const table = await screen.findByRole("table", { name: "Branches" });
		expect(
			await within(table).findAllByRole("cell", { name: "Singapore" })
		).toHaveLength(2);
		await user.click(screen.getByRole("button", { name: "Sort by City" }));
		await waitFor(() => {
			expect(searchesOf(calls, "/api/v1/companies/c-1/branches")).toContain(
				"size=100&sort=city%2Casc"
			);
		});
		await user.click(screen.getByRole("button", { name: "Sort by City" }));
		await waitFor(() => {
			expect(searchesOf(calls, "/api/v1/companies/c-1/branches")).toContain(
				"size=100&sort=city%2Cdesc"
			);
		});
		await user.type(
			screen.getByRole("searchbox", { name: "Search branch" }),
			"singapore"
		);
		expect(
			within(table).getByText("Nothing matches your search or filter.")
		).toBeVisible();
		expect(within(table).queryByText("Orchard")).not.toBeInTheDocument();
		expect(searchesOf(calls, "/api/v1/companies/c-1/branches")).toHaveLength(3);
	});

	it("asks the server for the chosen sort and status", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			...baseRoutes(),
			[BRANCHES]: pageReply([branch("b-1", "Main Branch")]),
		});
		await open("/organisation/branches");
		await screen.findByText("Main Branch");

		await user.click(
			screen.getByRole("button", { name: "Sort by Branch name" })
		);
		await waitFor(() =>
			expect(
				screen.getByRole("columnheader", { name: /Branch name/ })
			).toHaveAttribute("aria-sort", "descending")
		);
		await user.click(screen.getByRole("button", { name: "Sort by Status" }));
		await user.click(screen.getByRole("button", { name: "Filters" }));
		await user.click(screen.getByRole("button", { name: "Showing" }));
		await user.click(screen.getByRole("option", { name: "Active" }));

		await waitFor(() => {
			expect(searchesOf(calls, "/api/v1/companies/c-1/branches")).toEqual([
				"size=100&sort=name%2Casc",
				"size=100&sort=name%2Cdesc",
				"size=100&sort=status%2Casc",
				"size=100&sort=status%2Casc&status=ACTIVE",
			]);
		});
		expect(screen.getByRole("button", { name: "Showing" })).toHaveTextContent(
			"Active"
		);
	});

	it("searches the loaded branches by name without asking the server again", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			...baseRoutes(),
			[BRANCHES]: pageReply([
				branch("b-1", "Main Branch"),
				branch("b-2", "Orchard"),
			]),
		});
		await open("/organisation/branches");
		const table = await screen.findByRole("table", { name: "Branches" });
		await within(table).findByText("Orchard");

		await user.type(
			screen.getByRole("searchbox", { name: "Search branch" }),
			"  orch "
		);

		expect(bodyRows(table)).toHaveLength(1);
		expect(within(table).getByText("Orchard")).toBeVisible();
		await user.type(
			screen.getByRole("searchbox", { name: "Search branch" }),
			"zzz"
		);
		expect(
			within(table).getByRole("cell", {
				name: "Nothing matches your search or filter.",
			})
		).toBeVisible();
		expect(searchesOf(calls, "/api/v1/companies/c-1/branches")).toHaveLength(1);
	});

	it.each([
		{ status: "ACTIVE", statusAction: "Deactivate" },
		{ status: "INACTIVE", statusAction: "Activate" },
	])(
		"offers only what works, never a View or Duplicate that can't, and changes a $status branch's status after asking",
		async ({ status, statusAction }) => {
			const user = userEvent.setup();
			const next = status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
			const calls = stubApi({
				...baseRoutes(),
				[BRANCHES]: pageReply([branch("b-1", "Main Branch", status)]),
				"PUT /api/v1/companies/c-1/branches/b-1": {
					status: 200,
					body: envelope(branch("b-1", "Main Branch", next)),
				},
			});
			await open("/organisation/branches");

			const trigger = await screen.findByRole("button", {
				name: "More actions for Main Branch",
			});
			expect(
				screen.getByRole("button", { name: "Edit Main Branch" })
			).toBeEnabled();
			await user.click(trigger);

			const menu = screen.getByRole("menu");
			const items = within(menu).getAllByRole("menuitem");
			expect(items.map((item) => item.textContent)).toEqual([statusAction]);
			expect(
				within(menu).queryByRole("menuitem", { name: "Edit" })
			).not.toBeInTheDocument();

			await user.click(
				within(menu).getByRole("menuitem", { name: statusAction })
			);
			// Nothing is sent until the person confirms.
			const dialog = await screen.findByRole("dialog", {
				name: `${statusAction} Main Branch`,
			});
			expect(calls.some((call) => call.method === "PUT")).toBe(false);
			await user.click(
				within(dialog).getByRole("button", { name: `${statusAction} branch` })
			);

			await waitFor(() => {
				expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
			});
			expect(
				calls.filter((call) => call.method === "PUT").map((call) => call.body)
			).toEqual([
				{
					name: "Main Branch",
					code: "SG-ORC-01",
					city: "Singapore",
					country: "SG",
					timeZone: "Asia/Singapore",
					status: next,
				},
			]);
		}
	);

	it("says when there are no branches yet", async () => {
		stubApi({ ...baseRoutes(), [BRANCHES]: pageReply([]) });
		await open("/organisation/branches");

		expect(
			await screen.findByRole("cell", { name: "No branches yet." })
		).toBeVisible();
	});

	it("says when only the first page of branches is shown", async () => {
		stubApi({
			...baseRoutes(),
			[BRANCHES]: pageReply([branch("b-1", "Main Branch")], 150),
		});
		await open("/organisation/branches");

		expect(
			await screen.findByText(
				"Showing the first 1 of 150. Use the status filter to narrow the list."
			)
		).toBeVisible();
	});

	it("shows the list to a person granted only at one department, since the API filters it", async () => {
		const calls = stubApi({
			...baseRoutes(),
			[WORKSPACE]: departmentScopedWorkspaceReply(["branch:read"]),
			[BRANCHES]: pageReply([branch("b-1", "Orchard")]),
		});
		await open("/organisation/branches");

		const table = await screen.findByRole("table", { name: "Branches" });
		expect(await within(table).findByText("Orchard")).toBeVisible();
		expect(searchesOf(calls, "/api/v1/companies/c-1/branches")).toHaveLength(1);
	});

	it("never asks for branches the workspace does not grant", async () => {
		const calls = stubApi(baseRoutes([]));
		await open("/organisation/branches");

		expect(
			await screen.findByText("You don’t have permission to view this list.")
		).toBeVisible();
		expect(screen.queryByRole("table")).not.toBeInTheDocument();
		expect(searchesOf(calls, "/api/v1/companies/c-1/branches")).toEqual([]);
	});

	it("treats a refused list as hidden and a failed one as an alert", async () => {
		stubApi({
			...baseRoutes(),
			[BRANCHES]: problemReply(403, "AUTHORIZATION_DENIED"),
			[DEPARTMENTS]: problemReply(400, "INVALID_SORT_FIELD"),
		});
		const opened = await open("/organisation/branches");

		expect(
			await screen.findByText("You don’t have permission to view this list.")
		).not.toHaveAttribute("role");

		await opened.router.navigate({ to: "/organisation/departments" });

		expect(
			await screen.findByText("We couldn’t load this list. Please try again.")
		).toHaveAttribute("role", "alert");
	});
});

describe("Departments", () => {
	it("starts on the first Branch by name without a Branch column, and offers All branches last", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			...baseRoutes(),
			[DEPARTMENTS]: pageReply([department("d-1", "Front Office")]),
		});
		const opened = await open("/organisation/departments");
		await screen.findByRole("table", { name: "Departments" });

		expect(screen.getByRole("button", { name: "Branch" })).toHaveTextContent(
			"Orchard"
		);
		const headers = (): Array<string | null> =>
			within(screen.getByRole("table", { name: "Departments" }))
				.getAllByRole("columnheader")
				.map((header) => header.textContent);
		expect(headers()).toEqual([
			"Select all",
			"Department name",
			"Status",
			"Created",
			"Actions",
		]);
		// Departments are the list itself: their Filters hold no Department.
		await user.click(screen.getByRole("button", { name: "Filters" }));
		expect(
			screen.queryByRole("button", { name: "Department" })
		).not.toBeInTheDocument();
		await user.keyboard("{Escape}");
		await afterFocusReturns();
		await user.click(screen.getByRole("button", { name: "Branch" }));
		await user.click(screen.getByRole("option", { name: "All branches" }));

		await waitFor(() => {
			expect(searchesOf(calls, "/api/v1/companies/c-1/departments")).toEqual([
				"size=100&sort=name%2Casc&branchId=b-1",
				"size=100&sort=name%2Casc",
			]);
		});
		expect(opened.router.state.location.search).toEqual({ branch: "all" });
		await waitFor(() => {
			expect(headers()).toContain("Branch");
		});
	});

	it("shows when each department was created and sorts by it on the server", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			...baseRoutes(),
			[DEPARTMENTS]: pageReply([department("d-1", "Front Office")]),
		});
		await open("/organisation/departments?branch=all");
		const table = await screen.findByRole("table", { name: "Departments" });
		await within(table).findByText("Front Office");

		expectCreatedCell(table);
		await user.click(screen.getByRole("button", { name: "Sort by Created" }));
		await waitFor(() => {
			expect(searchesOf(calls, "/api/v1/companies/c-1/departments")).toEqual([
				"size=100&sort=name%2Casc",
				"size=100&sort=createdAt%2Casc",
			]);
		});
	});

	it("lists the company's departments with the same toolbar and filter", async () => {
		const calls = stubApi({
			...baseRoutes(),
			[DEPARTMENTS]: pageReply([department("d-1", "Front Office")]),
		});
		await open("/organisation/departments?branch=all");

		expect(
			await screen.findByRole("heading", { level: 1, name: "Departments" })
		).toBeVisible();
		const table = await screen.findByRole("table", { name: "Departments" });
		expect(await within(table).findByText("Front Office")).toBeVisible();
		expect(
			within(table)
				.getAllByRole("columnheader")
				.map((header) => header.textContent)
		).toEqual([
			"Select all",
			"Department name",
			"Branch",
			"Status",
			"Created",
			"Actions",
		]);
		expectPhoneColumns(table, "Department name");
		expect(
			screen.getByRole("searchbox", { name: "Search department" })
		).toBeVisible();
		expect(
			screen.queryByRole("button", { name: "Create department" })
		).not.toBeInTheDocument();
		expect(searchesOf(calls, "/api/v1/companies/c-1/departments")).toEqual([
			"size=100&sort=name%2Casc",
		]);
	});

	it("keeps the status filter behind Filters and lists it as a chip while set", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			...baseRoutes(),
			[DEPARTMENTS]: pageReply([department("d-1", "Front Office")]),
		});
		await open("/organisation/departments?branch=all");
		await screen.findByRole("table", { name: "Departments" });

		expect(
			screen.queryByRole("button", { name: "Showing" })
		).not.toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Filters" }));
		expect(screen.getByRole("button", { name: "Showing" })).toHaveTextContent(
			"All departments"
		);
		await user.click(screen.getByRole("button", { name: "Showing" }));
		await user.click(screen.getByRole("option", { name: "Inactive" }));

		expect(
			screen.getByRole("list", { name: "Active filters" })
		).toHaveTextContent("Showing: Inactive");
		await user.click(
			screen.getByRole("button", { name: "Remove Showing: Inactive" })
		);
		await waitFor(() => {
			expect(searchesOf(calls, "/api/v1/companies/c-1/departments")).toEqual([
				"size=100&sort=name%2Casc",
				"size=100&sort=name%2Casc&status=INACTIVE",
				"size=100&sort=name%2Casc",
			]);
		});
		expect(
			screen.queryByRole("list", { name: "Active filters" })
		).not.toBeInTheDocument();
	});

	it("never selects or asks for a Branch outside the person's scope, whatever the URL says", async () => {
		const calls = stubApi({
			...baseRoutes(),
			// Read held only at Kitchen (d-1) of Orchard; Tampines (b-2) is out of scope.
			[WORKSPACE]: departmentScopedWorkspaceReply(["department:read"]),
			[DEPARTMENTS]: pageReply([department("d-1", "Kitchen")]),
		});
		const opened = await open("/organisation/departments?branch=b-2");
		await screen.findByRole("table", { name: "Departments" });

		// The one Branch in scope, named as text.
		expect(
			within(screen.getByRole("banner")).getByText("Orchard")
		).toBeVisible();
		await waitFor(() => {
			expect(opened.router.state.location.search).toEqual({});
		});
		expect(
			searchesOf(calls, "/api/v1/companies/c-1/departments").every(
				(search) => !search.includes("b-2")
			)
		).toBe(true);
	});

	it.each([
		{ status: "ACTIVE", statusAction: "Deactivate" },
		{ status: "INACTIVE", statusAction: "Activate" },
	])(
		"changes a $status department's status under its branch after asking",
		async ({ status, statusAction }) => {
			const user = userEvent.setup();
			const next = status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
			const calls = stubApi({
				...baseRoutes(),
				[DEPARTMENTS]: pageReply([department("d-1", "Front Office", status)]),
				"PUT /api/v1/companies/c-1/branches/b-1/departments/d-1": {
					status: 200,
					body: envelope(department("d-1", "Front Office", next)),
				},
			});
			await open("/organisation/departments");

			await user.click(
				await screen.findByRole("button", {
					name: "More actions for Front Office",
				})
			);
			const menu = screen.getByRole("menu");
			expect(
				within(menu)
					.getAllByRole("menuitem")
					.map((item) => item.textContent)
			).toEqual(["Edit", statusAction]);

			await user.click(
				within(menu).getByRole("menuitem", { name: statusAction })
			);
			// Nothing is sent until the person confirms.
			const dialog = await screen.findByRole("dialog", {
				name: `${statusAction} Front Office`,
			});
			expect(calls.some((call) => call.method === "PUT")).toBe(false);
			await user.click(
				within(dialog).getByRole("button", {
					name: `${statusAction} department`,
				})
			);

			await waitFor(() => {
				expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
			});
			expect(
				calls.filter((call) => call.method === "PUT").map((call) => call.body)
			).toEqual([{ name: "Front Office", status: next }]);
		}
	);
});

describe("Access roles", () => {
	it("lists access roles with their type, permission reach, people and status", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			...baseRoutes(),
			[ACCESS_ROLES]: pageReply([
				{
					accessRoleId: "r-1",
					companyId: "c-1",
					name: "System Owner",
					protectedRole: true,
					kind: "COMPANY",
					status: "ACTIVE",
					permissions: ["branch:read", "branch:create"],
					holderCount: 1,
				},
				{
					accessRoleId: "r-2",
					companyId: "c-1",
					name: "Manager",
					protectedRole: false,
					kind: "LOCAL",
					status: "ACTIVE",
					permissions: ["branch:read", "department:read", "leave:approve"],
					holderCount: 3,
				},
				{
					accessRoleId: "r-3",
					companyId: "c-1",
					name: "Staff",
					protectedRole: false,
					kind: "LOCAL",
					status: "ACTIVE",
					permissions: ["leave:create"],
					holderCount: 0,
				},
			]),
		});
		await open("/settings/access-roles");

		expect(
			await screen.findByRole("heading", { level: 1, name: "Access roles" })
		).toBeVisible();
		// The roles page opens from Settings' list; its back link returns there.
		expect(
			within(screen.getByRole("main")).getByRole("link", { name: "Settings" })
		).toHaveAttribute("href", "/settings");
		const table = await screen.findByRole("table", { name: "Access roles" });
		await within(table).findByText("Manager");
		expect(
			within(table)
				.getAllByRole("columnheader")
				.map((header) => header.textContent)
		).toEqual([
			"Select all",
			"Access role",
			"Where",
			"What it allows",
			"People",
			"Status",
			"Actions",
		]);
		expectPhoneColumns(table, "Access role");
		// Each cell's own content: on phones the name's cell adds a line of the hidden columns after it.
		expect(
			bodyRows(table).map((row) =>
				within(row)
					.getAllByRole("cell")
					.slice(1, 5)
					.map((cell) => cell.firstChild?.textContent)
			)
		).toEqual([
			["System Owner", "Whole company", "Full system access", "1 person"],
			// Keys this app doesn't know (leave:approve, leave:create) aren't summarised.
			["Manager", "Branches or departments", "Organisation: View", "3 people"],
			["Staff", "Branches or departments", "No permissions yet.", "0 people"],
		]);
		expect(
			screen.getByRole("button", { name: "Edit System Owner" })
		).toBeDisabled();
		expect(screen.getByRole("button", { name: "Edit Manager" })).toBeEnabled();
		// The status filter waits behind Filters; nothing is set.
		expect(screen.getByRole("button", { name: "Filters" })).toBeVisible();
		expect(
			screen.queryByRole("list", { name: "Active filters" })
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Create access role" })
		).not.toBeInTheDocument();

		await user.click(
			screen.getByRole("button", { name: "Sort by Access role" })
		);

		await waitFor(() => {
			expect(searchesOf(calls, "/api/v1/companies/c-1/access-roles")).toEqual([
				"size=100&sort=name%2Casc",
				"size=100&sort=name%2Cdesc",
			]);
		});
	});
});

describe("Job titles", () => {
	it("narrows the default Branch to a Department, kept in the URL, and drops the columns they fix", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			...baseRoutes(),
			[JOB_TITLES]: pageReply([jobTitle("j-1", "Shift supervisor")]),
		});
		const opened = await open("/organisation/job-titles");
		await screen.findByRole("table", { name: "Job titles" });

		expect(screen.getByRole("button", { name: "Branch" })).toHaveTextContent(
			"Orchard"
		);
		await user.click(screen.getByRole("button", { name: "Filters" }));
		await user.click(screen.getByRole("button", { name: "Department" }));
		// One Branch: only its Departments, with no Branch headings.
		expect(
			within(screen.getByRole("listbox")).queryByRole("group")
		).not.toBeInTheDocument();
		await user.click(screen.getByRole("option", { name: "Kitchen" }));

		await waitFor(() => {
			expect(searchesOf(calls, "/api/v1/companies/c-1/job-titles")).toEqual([
				"size=100&sort=name%2Casc&branchId=b-1",
				"size=100&sort=name%2Casc&branchId=b-1&departmentId=d-1",
			]);
		});
		expect(opened.router.state.location.search).toEqual({ department: "d-1" });
		const table = screen.getByRole("table", { name: "Job titles" });
		expect(
			within(table)
				.getAllByRole("columnheader")
				.map((header) => header.textContent)
		).toEqual([
			"Select all",
			"Job title",
			"People",
			"Grade",
			"Status",
			"Created",
			"Actions",
		]);
		expect(
			screen.getByRole("list", { name: "Active filters" })
		).toHaveTextContent("Department: Orchard › Kitchen");

		await user.click(screen.getByRole("button", { name: "Clear filters" }));

		// The Branch is the header's scope, not a filter: clearing keeps it.
		await waitFor(() => {
			expect(opened.router.state.location.search).toEqual({});
		});
		expect(screen.getByRole("button", { name: "Branch" })).toHaveTextContent(
			"Orchard"
		);
	});

	it("offers every Department under its Branch while All branches is chosen", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			...baseRoutes(),
			[JOB_TITLES]: pageReply([jobTitle("j-1", "Shift supervisor")]),
		});
		const opened = await open("/organisation/job-titles?branch=all");
		await screen.findByRole("table", { name: "Job titles" });

		await user.click(screen.getByRole("button", { name: "Filters" }));
		await user.click(screen.getByRole("button", { name: "Department" }));
		await user.click(
			within(screen.getByRole("group", { name: "Tampines" })).getByRole(
				"option",
				{ name: "Front" }
			)
		);

		await waitFor(() => {
			expect(opened.router.state.location.search).toEqual({
				branch: "all",
				department: "d-3",
			});
		});
		expect(
			screen.getByRole("list", { name: "Active filters" })
		).toHaveTextContent("Department: Tampines › Front");
		expect(searchesOf(calls, "/api/v1/companies/c-1/job-titles")).toEqual([
			"size=100&sort=name%2Casc",
			"size=100&sort=name%2Casc&departmentId=d-3",
		]);
	});

	it("never selects, shows or asks for a Department outside the person's scope, whatever the URL says", async () => {
		const calls = stubApi({
			...baseRoutes(),
			// Read held only at Kitchen (d-1) of Orchard; d-9 is in no scope.
			[WORKSPACE]: departmentScopedWorkspaceReply(["job_title:read"]),
			[JOB_TITLES]: pageReply([jobTitle("j-1", "Shift supervisor")]),
		});
		await open("/organisation/job-titles?branch=b-1&department=d-9");
		await screen.findByRole("table", { name: "Job titles" });

		expect(
			within(screen.getByRole("banner")).getByText("Orchard")
		).toBeVisible();
		expect(
			screen.queryByRole("list", { name: "Active filters" })
		).not.toBeInTheDocument();
		expect(searchesOf(calls, "/api/v1/companies/c-1/job-titles")).toEqual([
			"size=100&sort=name%2Casc&branchId=b-1",
		]);
	});

	it("shows when each job title was created and sorts by it on the server", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			...baseRoutes(),
			[JOB_TITLES]: pageReply([jobTitle("j-1", "Shift supervisor")]),
		});
		await open("/organisation/job-titles?branch=all");
		const table = await screen.findByRole("table", { name: "Job titles" });
		await within(table).findByText("Shift supervisor");

		expectCreatedCell(table);
		await user.click(screen.getByRole("button", { name: "Sort by Created" }));
		await waitFor(() => {
			expect(searchesOf(calls, "/api/v1/companies/c-1/job-titles")).toEqual([
				"size=100&sort=name%2Casc",
				"size=100&sort=createdAt%2Casc",
			]);
		});
	});

	it("lists the company's job titles with server sort and status filter", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			...baseRoutes(),
			[JOB_TITLES]: pageReply([
				jobTitle("j-1", "Shift supervisor", { holderCount: 3 }),
				jobTitle("j-2", "Trainee", { status: "INACTIVE" }),
			]),
		});
		await open("/organisation/job-titles?branch=all");

		expect(
			await screen.findByRole("heading", { level: 1, name: "Job titles" })
		).toBeVisible();
		const table = await screen.findByRole("table", { name: "Job titles" });
		expect(await within(table).findByText("Shift supervisor")).toBeVisible();
		expect(
			within(table)
				.getAllByRole("columnheader")
				.map((header) => header.textContent)
		).toEqual([
			"Select all",
			"Job title",
			"Branch",
			"Department",
			"People",
			"Grade",
			"Status",
			"Created",
			"Actions",
		]);
		expect(
			bodyRows(table).map((row) =>
				within(row)
					.getAllByRole("cell")
					.slice(2, 7)
					.map((cell) => cell.textContent)
			)
		).toEqual([
			["Orchard", "Kitchen", "3 people", "—", "Active"],
			["Orchard", "Kitchen", "0 people", "—", "Inactive"],
		]);
		expectPhoneColumns(table, "Job title");
		// The count is not a sort the API offers.
		expect(
			screen.queryByRole("button", { name: "Sort by People" })
		).not.toBeInTheDocument();
		expect(
			screen.getByRole("searchbox", { name: "Search job title" })
		).toBeVisible();
		expect(
			screen.queryByRole("button", { name: "Create job title" })
		).not.toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Filters" }));
		expect(screen.getByRole("button", { name: "Showing" })).toHaveTextContent(
			"All job titles"
		);

		await user.click(screen.getByRole("button", { name: "Showing" }));
		await user.click(screen.getByRole("option", { name: "Inactive" }));
		await user.keyboard("{Escape}");
		await user.click(screen.getByRole("button", { name: "Sort by Status" }));

		await waitFor(() => {
			expect(searchesOf(calls, "/api/v1/companies/c-1/job-titles")).toEqual([
				"size=100&sort=name%2Casc",
				"size=100&sort=name%2Casc&status=INACTIVE",
				"size=100&sort=status%2Casc&status=INACTIVE",
			]);
		});
	});

	it("shows a description as a muted second line under the name, with the full text on hover", async () => {
		stubApi({
			...baseRoutes(),
			[JOB_TITLES]: pageReply([
				jobTitle("j-1", "Shift supervisor", {
					description: "Runs the floor and opens the store.",
				}),
				jobTitle("j-2", "Trainee"),
			]),
		});
		await open("/organisation/job-titles");

		const table = await screen.findByRole("table", { name: "Job titles" });
		await within(table).findByText("Trainee");
		const [described, plain] = bodyRows(table).map(
			(row) => within(row).getAllByRole("cell")[1]
		);
		expect(described).toHaveTextContent(
			"Shift supervisorRuns the floor and opens the store."
		);
		expect(
			within(described as HTMLElement).getByText(
				"Runs the floor and opens the store."
			)
		).toHaveAttribute("title", "Runs the floor and opens the store.");
		// The name stands alone, with no description line under it (the hidden columns' line may follow).
		expect(plain?.firstChild?.textContent).toBe("Trainee");
		expect(plain?.querySelectorAll("span.block")).toHaveLength(0);
	});

	it.each([
		{ status: "ACTIVE", statusAction: "Deactivate" },
		{ status: "INACTIVE", statusAction: "Activate" },
	])(
		"changes a $status job title's status after asking",
		async ({ status, statusAction }) => {
			const user = userEvent.setup();
			const next = status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
			const calls = stubApi({
				...baseRoutes([...EVERY_PERMISSION, "job_title:update"]),
				[JOB_TITLES]: pageReply([
					jobTitle("j-1", "Shift supervisor", {
						status,
						description: "Runs the floor.",
					}),
				]),
				"PUT /api/v1/companies/c-1/branches/b-1/departments/d-1/job-titles/j-1":
					{
						status: 200,
						body: envelope(
							jobTitle("j-1", "Shift supervisor", { status: next })
						),
					},
			});
			await open("/organisation/job-titles");

			await user.click(
				await screen.findByRole("button", {
					name: "More actions for Shift supervisor",
				})
			);
			await user.click(screen.getByRole("menuitem", { name: statusAction }));
			// Nothing is sent until the person confirms.
			const dialog = await screen.findByRole("dialog", {
				name: `${statusAction} Shift supervisor`,
			});
			expect(calls.some((call) => call.method === "PUT")).toBe(false);
			await user.click(
				within(dialog).getByRole("button", {
					name: `${statusAction} job title`,
				})
			);

			await waitFor(() => {
				expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
			});
			expect(
				calls.filter((call) => call.method === "PUT").map((call) => call.body)
			).toEqual([
				{
					name: "Shift supervisor",
					description: "Runs the floor.",
					status: next,
					gradeId: null,
				},
			]);
		}
	);

	it.each([
		{ holderCount: 12, confirm: "Deactivate for 12 people" },
		{ holderCount: 1, confirm: "Deactivate for 1 person" },
	])(
		"deactivates a title $holderCount people hold after saying they keep it",
		async ({ holderCount, confirm }) => {
			const user = userEvent.setup();
			const calls = stubApi({
				...baseRoutes([...EVERY_PERMISSION, "job_title:update"]),
				[JOB_TITLES]: pageReply([
					jobTitle("j-1", "Shift supervisor", { holderCount }),
				]),
				"PUT /api/v1/companies/c-1/branches/b-1/departments/d-1/job-titles/j-1":
					{
						status: 200,
						body: envelope(
							jobTitle("j-1", "Shift supervisor", {
								status: "INACTIVE",
								holderCount,
							})
						),
					},
			});
			await open("/organisation/job-titles");

			await user.click(
				await screen.findByRole("button", {
					name: "More actions for Shift supervisor",
				})
			);
			await user.click(screen.getByRole("menuitem", { name: "Deactivate" }));
			const dialog = await screen.findByRole("dialog", {
				name: "Deactivate Shift supervisor",
			});
			expect(dialog).toHaveTextContent(
				"They keep it, but it can’t be given to anyone else or added to shifts while it’s inactive."
			);
			await user.click(within(dialog).getByRole("button", { name: confirm }));

			await waitFor(() => {
				expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
			});
			expect(calls.filter((call) => call.method === "PUT")).toHaveLength(1);
		}
	);

	it("keeps the plain deactivate copy for a title nobody holds", async () => {
		const user = userEvent.setup();
		stubApi({
			...baseRoutes([...EVERY_PERMISSION, "job_title:update"]),
			[JOB_TITLES]: pageReply([jobTitle("j-1", "Shift supervisor")]),
		});
		await open("/organisation/job-titles");

		await user.click(
			await screen.findByRole("button", {
				name: "More actions for Shift supervisor",
			})
		);
		await user.click(screen.getByRole("menuitem", { name: "Deactivate" }));
		const dialog = await screen.findByRole("dialog", {
			name: "Deactivate Shift supervisor",
		});
		expect(dialog).toHaveTextContent(
			"The job title stays in your lists as inactive and can be activated again."
		);
		expect(
			within(dialog).getByRole("button", { name: "Deactivate job title" })
		).toBeVisible();
	});

	it("shows job titles to a person granted only at one department", async () => {
		stubApi({
			...baseRoutes(),
			[WORKSPACE]: departmentScopedWorkspaceReply(["job_title:read"]),
			[JOB_TITLES]: pageReply([jobTitle("j-1", "Shift supervisor")]),
		});
		await open("/organisation/job-titles");

		const table = await screen.findByRole("table", { name: "Job titles" });
		expect(await within(table).findByText("Shift supervisor")).toBeVisible();
	});

	it("never asks for job titles the workspace does not grant", async () => {
		const calls = stubApi(baseRoutes(["branch:read"]));
		await open("/organisation/job-titles");

		expect(
			await screen.findByText("You don’t have permission to view this list.")
		).toBeVisible();
		expect(searchesOf(calls, "/api/v1/companies/c-1/job-titles")).toEqual([]);
	});
});

describe("Organisation navigation", () => {
	it.each([
		{ path: "/organisation/branches", table: "Branches" },
		{ path: "/settings/access-roles", table: "Access roles" },
	])(
		"shows no Branch in the header on $table, which lists nothing by Branch",
		async ({ path, table }) => {
			stubApi({
				...baseRoutes(),
				[BRANCHES]: pageReply([branch("b-1", "Orchard")]),
				[ACCESS_ROLES]: pageReply([]),
			});
			await open(path);
			await screen.findByRole("table", { name: table });

			// Orchard and Tampines are both in reach, yet the header's slot stays empty.
			expect(
				within(screen.getByRole("banner")).queryByText("Branch")
			).not.toBeInTheDocument();
		}
	);

	it("opens each list from its overview card and keeps Organisation current", async () => {
		const user = userEvent.setup();
		stubApi({
			...baseRoutes(),
			[BRANCHES]: pageReply([branch("b-1", "Main Branch")]),
			[DEPARTMENTS]: pageReply([]),
			[ACCESS_ROLES]: pageReply([]),
			[JOB_TITLES]: pageReply([]),
		});
		const opened = await open("/organisation");
		const navigation = await screen.findByRole("navigation", {
			name: "Main navigation",
		});

		const hrefs = await Promise.all(
			["Branches", "Departments", "Job titles"].map(async (name) =>
				within(await screen.findByRole("region", { name }))
					.getByRole("link", { name: "View All" })
					.getAttribute("href")
			)
		);
		expect(hrefs).toEqual([
			"/organisation/branches",
			"/organisation/departments",
			"/organisation/job-titles",
		]);
		// Access roles live in Settings now: no card here.
		expect(
			screen.queryByRole("region", { name: "Access roles" })
		).not.toBeInTheDocument();

		await user.click(
			within(screen.getByRole("region", { name: "Branches" })).getByRole(
				"link",
				{ name: "View All" }
			)
		);

		expect(
			await screen.findByRole("heading", { level: 1, name: "Branches" })
		).toBeVisible();
		expect(opened.router.state.location.pathname).toBe(
			"/organisation/branches"
		);
		expect(
			within(navigation).getByRole("link", { name: "Organisation" })
		).toHaveAttribute("data-status", "active");
	});
});

it("keeps the rows and says access is being updated while a re-read is refused, then shows the new rows", async () => {
	stubApi({
		...baseRoutes(),
		[BRANCHES]: [
			pageReply([branch("b-1", "Main Branch", "INACTIVE")]),
			problemReply(503, "DECISION_ENGINE_STALE", { "Retry-After": "1" }),
			pageReply([branch("b-1", "Main Branch", "ACTIVE")]),
		],
	});
	// The app's own query defaults, so the refusal waits its Retry-After as in the app.
	app = await openApp(
		"/organisation/branches",
		new QueryClient({ defaultOptions: appQueryClient.getDefaultOptions() })
	);
	renderAuthApp(app);
	expect(await screen.findAllByText("Inactive")).not.toHaveLength(0);

	void app.queryClient.invalidateQueries({ queryKey: ["organisation"] });

	expect(
		await screen.findByText(
			"Access is being updated after a recent change. Trying again in a few seconds…"
		)
	).toBeInTheDocument();
	// The old rows stay on screen meanwhile.
	expect(screen.getAllByText("Inactive")).not.toHaveLength(0);
	await waitFor(
		() => {
			expect(screen.queryAllByText("Inactive")).toHaveLength(0);
		},
		{ timeout: 3_000 }
	);
	expect(
		screen.queryByText(
			"Access is being updated after a recent change. Trying again in a few seconds…"
		)
	).not.toBeInTheDocument();
});
