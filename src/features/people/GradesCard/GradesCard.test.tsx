import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { envelope, stubApi, type StubReply } from "@/common/testing/stubApi";
import { authTestI18n } from "@/features/auth/testingI18n";
import {
	gradeLadderFixture,
	gradeSummaryOf,
	memberGradeFixture,
} from "@/features/grades/fixtures";
import type { MemberProfileDetail } from "@/features/people/api";
import { GradesCard } from "@/features/people/GradesCard";
import { storyCompany } from "@/features/people/storyCompany";

const MEMBER = "/api/v1/companies/c-1/member-profiles/m-1";
const kent = {
	membershipId: "m-1",
	displayName: "Kent Chua",
	branchId: "b-1",
	departmentId: "d-1",
} as MemberProfileDetail;
const [so, sso, ss] = gradeLadderFixture().map(gradeSummaryOf);
// Sent oldest first, so the card's own order is what the test sees.
const HISTORY = [
	memberGradeFixture({ id: "entry-1", grade: so, effectiveFrom: "2026-03-01" }),
	memberGradeFixture({
		id: "entry-2",
		grade: sso,
		effectiveFrom: "2026-09-01",
	}),
];
const PROGRESSION = {
	heldGrade: sso,
	heldSince: "2026-09-01",
	nextGrade: ss,
	eligibleFrom: "2027-09-01",
	coursesStillNeeded: [{ skillId: "s-1", name: "Supervisor course" }],
};

const routes = (
	progression: unknown = PROGRESSION
): Record<string, StubReply> => ({
	"GET /api/v1/companies/c-1/grades": {
		status: 200,
		body: envelope(gradeLadderFixture()),
	},
	[`GET ${MEMBER}/grades`]: { status: 200, body: envelope(HISTORY) },
	[`GET ${MEMBER}/progression`]: { status: 200, body: envelope(progression) },
	[`POST ${MEMBER}/grades`]: { status: 201, body: envelope(HISTORY[0]) },
	[`DELETE ${MEMBER}/grades/entry-2`]: { status: 204 },
});

let calls: Array<{ method: string; path: string; body: unknown }> = [];
beforeEach(() => {
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
	calls = stubApi(routes());
});
afterEach(() => {
	resetApiClient();
	vi.unstubAllGlobals();
});

const show = (Story: () => ReactElement): void => {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	render(
		<I18nextProvider i18n={authTestI18n}>
			<QueryClientProvider client={client}>
				{storyCompany(client, "c-1")(Story, {
					parameters: { permissions: ["member_profile:read"] },
				} as never)}
			</QueryClientProvider>
		</I18nextProvider>
	);
};

/** The grades in the card, top row first. */
const gradesOf = (card: HTMLElement): Array<string> =>
	within(card)
		.getAllByRole("row")
		.slice(1)
		.map((row) => within(row).getAllByRole("cell")[0]?.textContent ?? "");

describe("GradesCard", () => {
	it("lists the latest grade first with its next grade, read-only for someone who may not change them", async () => {
		show(() => (
			<GradesCard changeable={false} companyId="c-1" profile={kent} />
		));

		const card = await screen.findByRole("region", { name: "Grades" });
		await waitFor(() => {
			expect(gradesOf(card)).toEqual([
				"SSO · Senior Security Officer",
				"SO · Security Officer",
			]);
		});
		expect(await within(card).findByText(/^Next: SS from/)).toBeVisible();
		expect(within(card).getByText("Supervisor course")).toBeVisible();
		expect(
			within(card).queryByRole("button", { name: /Add|Remove/ })
		).toBeNull();
	});

	it("shows no next grade when there is none to project", async () => {
		calls = stubApi(routes(null));
		show(() => (
			<GradesCard changeable={false} companyId="c-1" profile={kent} />
		));

		const card = await screen.findByRole("region", { name: "Grades" });
		await within(card).findByText("SO · Security Officer");
		await waitFor(() => {
			expect(calls.some((call) => call.path.endsWith("/progression"))).toBe(
				true
			);
		});
		expect(within(card).queryByText(/^Next:/)).toBeNull();
	});

	it("adds a grade from a day, sending the grade and the day", async () => {
		const user = userEvent.setup();
		show(() => <GradesCard changeable companyId="c-1" profile={kent} />);

		const card = await screen.findByRole("region", { name: "Grades" });
		await user.click(
			await within(card).findByRole("button", { name: "Add grade" })
		);
		const dialog = await screen.findByRole("dialog", { name: "Add grade" });
		await user.click(within(dialog).getByRole("button", { name: /^Grade/ }));
		await user.click(
			await screen.findByRole("option", { name: "SS · Security Supervisor" })
		);
		await user.click(within(dialog).getByRole("button", { name: "Add grade" }));

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).toBeNull();
		});
		const body = calls.find((call) => call.method === "POST")?.body as
			{ gradeId: string; effectiveFrom: string } | undefined;
		expect(body?.gradeId).toBe("grade-ss");
		expect(body?.effectiveFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
	});

	it("removes an entry only after asking", async () => {
		const user = userEvent.setup();
		show(() => <GradesCard changeable companyId="c-1" profile={kent} />);

		const card = await screen.findByRole("region", { name: "Grades" });
		await user.click(
			await within(card).findByRole("button", { name: /^Remove SSO from/ })
		);
		const confirm = await screen.findByRole("dialog", {
			name: "Remove SSO from Kent Chua?",
		});
		expect(calls.some((call) => call.method === "DELETE")).toBe(false);
		await user.click(within(confirm).getByRole("button", { name: "Remove" }));

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).toBeNull();
		});
		expect(calls.find((call) => call.method === "DELETE")?.path).toBe(
			`${MEMBER}/grades/entry-2`
		);
	});
});
