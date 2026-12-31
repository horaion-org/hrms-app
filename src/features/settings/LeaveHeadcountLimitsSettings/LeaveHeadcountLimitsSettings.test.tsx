import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
import type { LeaveHeadcountLimits } from "@/features/leaveHeadcountLimits/api";
import {
	COOK,
	LEAVE_HEADCOUNT_LIMITS_FIXTURE,
	leaveHeadcountLimitFixture,
} from "@/features/leaveHeadcountLimits/fixtures";
import type { Workspace } from "@/features/workspace/api";

const LIMITS = "/api/v1/companies/c-1/leave-headcount-limits";
const TITLE = "Leave headcount limits";
const BOTH_KEYS = [
	"leave_headcount_limit:read",
	"leave_headcount_limit:update",
];

/** Every limit editable, as a company admin reads them. */
const COMPANY_ADMIN_LIMITS: LeaveHeadcountLimits = {
	...LEAVE_HEADCOUNT_LIMITS_FIXTURE,
	limits: LEAVE_HEADCOUNT_LIMITS_FIXTURE.limits.map((limit) => ({
		...limit,
		canEdit: true,
	})),
};

/** Kitchen's admin: both keys at Kitchen (Orchard) only. */
const kitchenAdminWorkspace = (): Workspace =>
	effectiveWorkspace({
		companies: [
			{
				uuid: "c-1",
				name: "Company c-1",
				permissions: [],
				branches: TEST_BRANCHES.map((branch) => ({
					...branch,
					departments: branch.departments.map((department) =>
						department.name === "Kitchen"
							? { ...department, permissions: BOTH_KEYS }
							: department
					),
				})),
			},
		],
	});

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

const listReply = (limits: LeaveHeadcountLimits): StubReply => ({
	status: 200,
	body: envelope(limits),
});

const routes = (
	workspace: Workspace,
	list: StubReply,
	extra: Record<string, StubReply | Array<StubReply>> = {}
): Record<string, StubReply | Array<StubReply>> => ({
	"POST /api/v1/public/sessions/refreshes": accessPassReply(),
	"GET /api/v1/me": currentUserReply(),
	"GET /api/v1/me/workspace": { status: 200, body: envelope(workspace) },
	[`GET ${LIMITS}`]: list,
	...extra,
});

const openPanel = async (): Promise<HTMLElement> => {
	app = await openApp("/settings?section=leave-headcount-limits");
	renderAuthApp(app);
	return screen.findByRole("region", { name: TITLE });
};
const openTable = async (): Promise<HTMLElement> => {
	const panel = await openPanel();
	await within(panel).findByRole("table", { name: TITLE });
	return panel;
};

describe("LeaveHeadcountLimitsSettings", () => {
	it("adds a limit and says so", async () => {
		const user = userEvent.setup();
		const calls = stubApi(
			routes(companyWideWorkspace(BOTH_KEYS), listReply(COMPANY_ADMIN_LIMITS), {
				[`POST ${LIMITS}`]: {
					status: 201,
					body: envelope(leaveHeadcountLimitFixture()),
				},
			})
		);
		const panel = await openTable();

		await user.click(within(panel).getByRole("button", { name: "Add limit" }));
		const dialog = await screen.findByRole("dialog", { name: "Add limit" });
		await user.click(
			within(dialog).getByRole("checkbox", { name: "Annual leave" })
		);
		await user.click(within(dialog).getByRole("button", { name: "Add limit" }));

		expect(await screen.findByText("Limit added")).toBeVisible();
		expect(
			calls.find((call) => call.path === LIMITS && call.method === "POST")?.body
		).toMatchObject({
			maxPeopleOnLeave: 2,
			countedLeaveTypeIds: ["lt-annual"],
		});
	});

	it("edits a limit, sending it back whole", async () => {
		const user = userEvent.setup();
		const calls = stubApi(
			routes(companyWideWorkspace(BOTH_KEYS), listReply(COMPANY_ADMIN_LIMITS), {
				[`PUT ${LIMITS}/lhl-cook`]: {
					status: 200,
					body: envelope(leaveHeadcountLimitFixture()),
				},
			})
		);
		const panel = await openTable();

		await user.click(within(panel).getByRole("button", { name: /^Edit Cook/ }));
		const dialog = await screen.findByRole("dialog", { name: "Edit limit" });
		await user.click(within(dialog).getByRole("button", { name: "Save" }));

		expect(await screen.findByText("Limit saved")).toBeVisible();
		expect(calls.find((call) => call.method === "PUT")?.body).toEqual({
			maxPeopleOnLeave: 2,
			appliesToBranchIds: [],
			appliesToDepartmentIds: [],
			appliesToJobTitleIds: ["jt-cook"],
			periodStartDate: null,
			periodEndDate: null,
			repeatsEveryYear: false,
			countedLeaveTypeIds: ["lt-annual", "lt-unpaid", "lt-sick"],
			actionWhenLimitReached: "BLOCK_REQUEST",
		});
	});

	it("deletes a limit after saying approved leave stays, and words a refusal", async () => {
		const user = userEvent.setup();
		const calls = stubApi(
			routes(companyWideWorkspace(BOTH_KEYS), listReply(COMPANY_ADMIN_LIMITS), {
				[`DELETE ${LIMITS}/lhl-cook`]: [
					problemReply(403, "LEAVE_HEADCOUNT_LIMIT_NOT_COVERED"),
					{ status: 204 },
				],
			})
		);
		const panel = await openTable();

		await user.click(
			within(panel).getByRole("button", { name: /^More actions for Cook/ })
		);
		await user.click(screen.getByRole("menuitem", { name: "Delete" }));
		const confirm = await screen.findByRole("dialog", {
			name: "Delete this limit?",
		});
		expect(confirm).toHaveTextContent(
			"Cook: at most 2 on leave on the same day. Leave already approved stays."
		);
		await user.click(within(confirm).getByRole("button", { name: "Delete" }));
		expect(
			await within(confirm).findByText(
				"You can only set limits for your own branches or departments."
			)
		).toBeVisible();

		await user.click(within(confirm).getByRole("button", { name: "Delete" }));
		expect(await screen.findByText("Limit deleted")).toBeVisible();
		await waitFor(() => {
			expect(calls.filter((call) => call.method === "DELETE")).toHaveLength(2);
		});
	});

	it("shows a read-only reader the list alone", async () => {
		stubApi(
			routes(
				companyWideWorkspace(["leave_headcount_limit:read"]),
				listReply(LEAVE_HEADCOUNT_LIMITS_FIXTURE)
			)
		);
		const panel = await openTable();
		expect(within(panel).queryByRole("button")).toBeNull();
	});

	it("locks what a department admin doesn't manage, and offers their department and its job titles", async () => {
		const user = userEvent.setup();
		stubApi(
			routes(
				kitchenAdminWorkspace(),
				listReply({
					...LEAVE_HEADCOUNT_LIMITS_FIXTURE,
					jobTitleOptions: [COOK],
				})
			)
		);
		const panel = await openTable();
		expect(
			within(panel).getAllByRole("img", {
				name: "Covers people you don’t manage",
			})
		).toHaveLength(1);

		await user.click(within(panel).getByRole("button", { name: "Add limit" }));
		const reach = within(
			await screen.findByRole("dialog", { name: "Add limit" })
		).getByRole("radiogroup", { name: /Applies to/ });
		expect(
			within(reach).getByRole("radio", { name: "Chosen departments" })
		).toBeChecked();
		expect(
			within(reach).getByRole("radio", { name: "Chosen job titles" })
		).toBeVisible();
		expect(within(reach).getAllByRole("radio")).toHaveLength(2);
	});

	it.each([
		[
			"No limits yet.",
			listReply({ ...LEAVE_HEADCOUNT_LIMITS_FIXTURE, limits: [] }),
			BOTH_KEYS,
		],
		[
			"We couldn’t load the limits. Try again.",
			problemReply(400, "BROKEN"),
			BOTH_KEYS,
		],
		[
			"You don’t have permission to see these limits.",
			problemReply(403, "FORBIDDEN"),
			BOTH_KEYS,
		],
		[
			"You don’t have permission to see these limits.",
			listReply(LEAVE_HEADCOUNT_LIMITS_FIXTURE),
			[],
		],
	])("says %s", async (message, reply, keys) => {
		stubApi(routes(companyWideWorkspace(keys), reply));
		const panel = await openPanel();
		expect(await within(panel).findByText(message)).toBeVisible();
	});
});
