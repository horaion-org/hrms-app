import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetApiClient } from "@/common/api-client";
import { companyWideWorkspace } from "@/common/testing/effectiveWorkspace";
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
import { gradeLadderFixture } from "@/features/grades/fixtures";

const REFRESH = "POST /api/v1/public/sessions/refreshes";
const ME = "GET /api/v1/me";
const WORKSPACE = "GET /api/v1/me/workspace";
const GRADES = "GET /api/v1/companies/c-1/grades";
const ORDER = "PUT /api/v1/companies/c-1/grades/order";
const EVERY_KEY = ["member_profile:read", "skill:create", "skill:update"];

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

const routes = (permissions = EVERY_KEY): Record<string, StubReply> => ({
	[REFRESH]: accessPassReply(),
	[ME]: currentUserReply(),
	[WORKSPACE]: {
		status: 200,
		body: envelope(companyWideWorkspace(permissions)),
	},
	// Sent highest first, so the page's own order is what the test sees.
	[GRADES]: {
		status: 200,
		body: envelope([...gradeLadderFixture()].reverse()),
	},
});

const open = async (): Promise<HTMLElement> => {
	app = await openApp("/organisation/grades");
	renderAuthApp(app);
	return screen.findByRole("table", { name: "Grades" });
};

const LADDER_CODE = /^(SO|SSO|SS|SSS|CSO)$/;

/** The codes in the table, top row first. */
const codesOf = (table: HTMLElement): Array<string> =>
	within(table)
		.getAllByRole("row")
		.slice(1)
		.map((row) => within(row).getByText(LADDER_CODE).textContent ?? "");

const openMenuOf = async (name: string): Promise<void> => {
	await userEvent.click(
		screen.getByRole("button", { name: `More actions for ${name}` })
	);
};

describe("Grades", () => {
	it("lists the ladder lowest rank first, with months in the grade below", async () => {
		stubApi(routes());
		const table = await open();

		expect(
			screen.getByRole("heading", { level: 1, name: "Grades" })
		).toBeVisible();
		await within(table).findByText("Chief Security Officer");
		expect(codesOf(table)).toEqual(["SO", "SSO", "SS", "SSS", "CSO"]);
		expect(
			within(table).getByRole("cell", { name: "24 months" })
		).toBeVisible();
	});

	it("moves a grade up by sending the whole new order", async () => {
		const calls = stubApi({
			...routes(),
			[ORDER]: { status: 200, body: envelope(gradeLadderFixture()) },
		});
		const table = await open();
		await within(table).findByText("Security Supervisor");

		await openMenuOf("Security Supervisor");
		await userEvent.click(screen.getByRole("menuitem", { name: "Move up" }));

		await waitFor(() => {
			expect(calls.find((call) => call.method === "PUT")?.body).toEqual({
				gradeIds: [
					"grade-so",
					"grade-ss",
					"grade-sso",
					"grade-sss",
					"grade-cso",
				],
			});
		});
	});

	it("offers no move up for the lowest grade", async () => {
		stubApi(routes());
		const table = await open();
		await within(table).findByText("Security Officer");

		await openMenuOf("Security Officer");
		expect(screen.getByRole("menuitem", { name: "Move up" })).toHaveAttribute(
			"aria-disabled",
			"true"
		);
	});

	it("says when the ladder changed while moving", async () => {
		stubApi({ ...routes(), [ORDER]: problemReply(400, "INVALID_GRADE_ORDER") });
		const table = await open();
		await within(table).findByText("Security Supervisor");

		await openMenuOf("Security Supervisor");
		await userEvent.click(screen.getByRole("menuitem", { name: "Move down" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"The grades changed. They have been reloaded; try again."
		);
	});

	it("hides Add grade without skill:create, and moves without skill:update", async () => {
		stubApi(routes(["member_profile:read"]));
		const table = await open();
		await within(table).findByText("Security Supervisor");

		expect(
			screen.queryByRole("button", { name: "Add grade" })
		).not.toBeInTheDocument();
		await openMenuOf("Security Supervisor");
		expect(screen.getByRole("menuitem", { name: "Move up" })).toHaveAttribute(
			"aria-disabled",
			"true"
		);
	});
});
