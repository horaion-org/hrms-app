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
import { gradeFixture, gradeLadderFixture } from "@/features/grades/fixtures";
import {
	gradeBodyOf,
	initialGradeValues,
} from "@/features/grades/GradeDialog/schema";

const GRADES = "/api/v1/companies/c-1/grades";
const routes = (reply: StubReply): Record<string, StubReply> => ({
	"POST /api/v1/public/sessions/refreshes": accessPassReply(),
	"GET /api/v1/me": currentUserReply(),
	"GET /api/v1/me/workspace": {
		status: 200,
		body: envelope(
			companyWideWorkspace([
				"member_profile:read",
				"skill:create",
				"skill:update",
			])
		),
	},
	[`GET ${GRADES}`]: { status: 200, body: envelope(gradeLadderFixture()) },
	[`POST ${GRADES}`]: reply,
	[`PUT ${GRADES}/grade-sso`]: reply,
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

const openCreate = async (): Promise<HTMLElement> => {
	app = await openApp("/organisation/grades");
	renderAuthApp(app);
	await userEvent.click(
		await screen.findByRole("button", { name: "Add grade" })
	);
	return screen.findByRole("dialog", { name: "Add grade" });
};

describe("GradeDialog", () => {
	it("asks for a code and a name before it can be sent", async () => {
		const calls = stubApi(
			routes({ status: 201, body: envelope(gradeFixture()) })
		);
		const dialog = await openCreate();
		const submit = within(dialog).getByRole("button", { name: "Add grade" });

		expect(submit).toBeDisabled();
		await userEvent.type(
			within(dialog).getByRole("textbox", { name: "Code" }),
			"X"
		);
		await userEvent.type(
			within(dialog).getByRole("textbox", { name: "Name" }),
			"Trainee"
		);
		await userEvent.click(submit);

		expect(
			await within(dialog).findByText("Use 2 to 16 characters.")
		).toBeVisible();
		expect(
			calls.some((call) => call.method === "POST" && call.path === GRADES)
		).toBe(false);
	});

	it("sends the grade, and none for empty months", async () => {
		const calls = stubApi(
			routes({ status: 201, body: envelope(gradeFixture()) })
		);
		const dialog = await openCreate();
		await userEvent.type(
			within(dialog).getByRole("textbox", { name: "Code" }),
			"TR"
		);
		await userEvent.type(
			within(dialog).getByRole("textbox", { name: "Name" }),
			"Trainee"
		);
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Add grade" })
		);

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});
		expect(
			calls.find((call) => call.method === "POST" && call.path === GRADES)?.body
		).toEqual({
			code: "TR",
			name: "Trainee",
			monthsInGradeBelow: null,
		});
	});

	it("shows a code already in use on the Code field", async () => {
		stubApi(routes(problemReply(409, "GRADE_CODE_CONFLICT")));
		const dialog = await openCreate();
		await userEvent.type(
			within(dialog).getByRole("textbox", { name: "Code" }),
			"SO"
		);
		await userEvent.type(
			within(dialog).getByRole("textbox", { name: "Name" }),
			"Security Officer"
		);
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Add grade" })
		);

		const code = within(dialog).getByRole("textbox", { name: "Code" });
		await waitFor(() => {
			expect(code).toHaveAccessibleDescription("SO is already a grade code.");
		});
		expect(dialog).toBeInTheDocument();
	});

	it("edits a grade's status and months from the pencil", async () => {
		const calls = stubApi(
			routes({ status: 200, body: envelope(gradeFixture()) })
		);
		app = await openApp("/organisation/grades");
		renderAuthApp(app);
		await userEvent.click(
			await screen.findByRole("button", {
				name: "Edit Senior Security Officer",
			})
		);
		const dialog = await screen.findByRole("dialog", { name: "Edit grade" });
		const months = within(dialog).getByRole("spinbutton", {
			name: "Months in the grade below",
		});
		expect(months).toHaveValue(6);
		await userEvent.clear(months);
		await userEvent.type(months, "9");
		await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});
		expect(calls.find((call) => call.method === "PUT")?.body).toEqual({
			code: "SSO",
			name: "Senior Security Officer",
			monthsInGradeBelow: 9,
			status: "ACTIVE",
		});
	});
});

describe("grade form values", () => {
	it("start from the grade being edited, or an empty active one", () => {
		expect(initialGradeValues(undefined)).toEqual({
			code: "",
			name: "",
			monthsInGradeBelow: "",
			status: "ACTIVE",
		});
		expect(
			initialGradeValues(gradeFixture({ monthsInGradeBelow: null }))
		).toMatchObject({ code: "SO", monthsInGradeBelow: "" });
	});

	it("send empty months as none and typed months as a number", () => {
		const values = initialGradeValues(gradeFixture());
		expect(gradeBodyOf({ ...values, monthsInGradeBelow: "" })).toEqual({
			code: "SO",
			name: "Security Officer",
			monthsInGradeBelow: null,
		});
		expect(gradeBodyOf({ ...values, monthsInGradeBelow: "12" })).toMatchObject({
			monthsInGradeBelow: 12,
		});
	});
});
