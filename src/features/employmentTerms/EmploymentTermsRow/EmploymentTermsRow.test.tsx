import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetApiClient } from "@/common/api-client";
import { effectiveWorkspace } from "@/common/testing/effectiveWorkspace";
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
import {
	FIVE_DAY_WEEK,
	MEMBER_ON_STANDARD,
	MEMBER_TERMS,
	SIX_DAY_SHIFT,
	STANDARD_WEEK,
	TERMS_PRESETS,
	termsListResponse,
} from "@/features/employmentTerms/fixtures";

const COMPANY = "/api/v1/companies/c-1";
const PROFILE = `${COMPANY}/member-profiles/m-1`;
const MEMBER_TERMS_PATH = `${PROFILE}/employment-terms`;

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
							],
						},
					],
				},
			],
		})
	),
});

const kent = {
	membershipId: "m-1",
	employeeCode: "EMP-10392",
	displayName: "Kent Chua",
	email: "kent.chua@company.com",
	phone: null,
	branchId: "b-1",
	branchName: "Orchard",
	departmentId: "d-1",
	departmentName: "Kitchen",
	jobTitleId: null,
	jobTitleName: null,
	status: "ACTIVE",
	dateOfBirth: null,
	employmentType: "FULL_TIME",
	hireDate: "2025-03-01",
	probationEndDate: null,
	endDate: null,
	reportsTo: null,
	invitationPending: false,
};

const CHANGER = workspaceReply(
	["member_profile:read", "employment_terms:read"],
	["member_employment_terms:read", "member_employment_terms:update"]
);

/** A changer who may also edit the profile, so Edit profile opens with Change…. */
const EDITOR = workspaceReply(
	["member_profile:read", "employment_terms:read"],
	[
		"member_profile:update",
		"member_employment_terms:read",
		"member_employment_terms:update",
	]
);

/** Edit profile, where terms are changed. */
const EDITING = "/people/m-1?edit=true";

const routes = (
	workspace: StubReply,
	terms: StubReply | Array<StubReply> = {
		status: 200,
		body: envelope(MEMBER_TERMS),
	},
	extra: Record<string, StubReply | Array<StubReply>> = {}
): Record<string, StubReply | Array<StubReply>> => ({
	"POST /api/v1/public/sessions/refreshes": accessPassReply(),
	"GET /api/v1/me": currentUserReply(),
	"GET /api/v1/me/workspace": workspace,
	[`GET ${PROFILE}`]: { status: 200, body: envelope(kent) },
	[`GET ${MEMBER_TERMS_PATH}`]: terms,
	[`GET ${COMPANY}/employment-terms`]: {
		status: 200,
		body: envelope(
			termsListResponse([STANDARD_WEEK, FIVE_DAY_WEEK, SIX_DAY_SHIFT])
		),
	},
	[`GET ${COMPANY}/employment-terms/presets`]: {
		status: 200,
		body: envelope(TERMS_PRESETS),
	},
	...extra,
});

let app: OpenedApp | undefined;
beforeEach(() => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	// Only the clock is fixed, so the sample change of 4 Jan 2027 is still ahead.
	vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-10T09:00:00") });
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

const open = async (entry = "/people/m-1"): Promise<HTMLElement> => {
	app = await openApp(entry);
	renderAuthApp(app);
	return screen.findByRole("region", { name: /Employment information/ });
};

describe("A person's employment terms", () => {
	it("read in short, since when, with the change ahead and a link to the terms", async () => {
		stubApi(routes(CHANGER));
		const card = await open();

		const link = await within(card).findByRole("link", {
			name: "View Six-day shift, 12 h in Settings",
		});
		expect(link).toHaveAttribute(
			"href",
			"/settings?section=employment&terms=terms-six-day-shift"
		);
		// The kind beside the name, then the week in a few words; the full sentence lives in Settings.
		// given_terms_when_shown_then_noShiftWorkPill: shift work is gone (API ADR-0124).
		expect(within(card).queryByText("Shift work")).toBeNull();
		expect(card).toHaveTextContent(
			"44 h over 6 days · Roster picks the rest day · Since 1 Mar 2025"
		);
		expect(card).not.toHaveTextContent("Full-time, 6 days a week");
		expect(card).toHaveTextContent(
			"Changes to Five-day week, 44 h from 4 Jan 2027."
		);
		// Read, terms are only shown: they are changed under Edit profile.
		expect(within(card).queryByRole("button", { name: "Change…" })).toBeNull();
		expect(within(card).getByRole("button", { name: "History" })).toBeVisible();
	});

	it("given_anyTerms_when_shown_then_noMismatchCallout", async () => {
		// An API before full-time or part-time followed the terms still sends a mismatch: it is not shown.
		stubApi(
			routes(CHANGER, {
				status: 200,
				body: envelope({
					...MEMBER_TERMS,
					mismatch: { employmentType: "PART_TIME", effectiveWeekMinutes: 2640 },
				}),
			})
		);
		const card = await open();

		await within(card).findByRole("button", { name: "History" });
		expect(card).not.toHaveTextContent("Their employment type");
		expect(within(card).queryByRole("note")).toBeNull();
	});

	it("offer Change… under Edit profile, with the change ahead said there too", async () => {
		stubApi(routes(EDITOR));
		const card = await open(EDITING);

		expect(
			await within(card).findByRole("button", { name: "Change…" })
		).toBeVisible();
		expect(card).toHaveTextContent(
			"Changes to Five-day week, 44 h from 4 Jan 2027."
		);
	});

	it("show History read-only when read, with no correction or cancelling", async () => {
		const user = userEvent.setup();
		stubApi(routes(CHANGER));
		const card = await open();

		await user.click(
			await within(card).findByRole("button", { name: "History" })
		);
		const history = await screen.findByRole("dialog", {
			name: "Employment terms history",
		});
		expect(history).toHaveTextContent("Five-day week, 44 h");
		expect(
			within(history).queryByRole("button", { name: /^Correct the entry/ })
		).toBeNull();
		expect(
			within(history).queryByRole("button", { name: /^Cancel the change/ })
		).toBeNull();
	});

	it("are read-only without member_employment_terms:update", async () => {
		stubApi(
			routes(
				workspaceReply(
					["member_profile:read"],
					["member_employment_terms:read"]
				)
			)
		);
		const card = await open();

		expect(await within(card).findByText("Six-day shift, 12 h")).toBeVisible();
		expect(within(card).queryByRole("button", { name: "Change…" })).toBeNull();
		expect(within(card).queryByRole("link", { name: /View / })).toBeNull();
	});

	it("are left out, and never asked for, without member_employment_terms:read", async () => {
		const calls = stubApi(routes(workspaceReply(["member_profile:read"])));
		const without = await open();
		await within(without).findByText("Full-time");
		expect(within(without).queryByText("Employment terms")).toBeNull();
		expect(calls.some((call) => call.path === MEMBER_TERMS_PATH)).toBe(false);
	});

	it("name the terms someone was given when terms were introduced, as their own", async () => {
		const user = userEvent.setup();
		stubApi(
			routes(CHANGER, { status: 200, body: envelope(MEMBER_ON_STANDARD) })
		);
		const card = await open();

		expect(
			await within(card).findByRole("link", {
				name: "View Standard week in Settings",
			})
		).toHaveTextContent("Standard week");
		expect(card).toHaveTextContent("Since 3 Jun 2024");
		expect(card).not.toHaveTextContent(/\(default\)|Not set for them/);

		await user.click(within(card).getByRole("button", { name: "History" }));
		const history = await screen.findByRole("dialog", {
			name: "Employment terms history",
		});
		expect(history).toHaveTextContent(
			"Set when employment terms were introduced"
		);
	});

	it("show the next change ahead, not the furthest", async () => {
		const later = {
			...MEMBER_TERMS.history[0]!,
			id: "entry-later",
			effectiveFrom: "2027-03-01",
			termsName: "Part-time, 20 h",
		};
		stubApi(
			routes(CHANGER, {
				status: 200,
				body: envelope({
					...MEMBER_TERMS,
					history: [later, ...MEMBER_TERMS.history],
				}),
			})
		);
		const card = await open();

		expect(
			await within(card).findByText(
				"Changes to Five-day week, 44 h from 4 Jan 2027."
			)
		).toBeVisible();
		expect(card).not.toHaveTextContent("Part-time, 20 h");
	});

	it("change from a Monday, with contracted hours, and no employment type mismatch", async () => {
		const calls = stubApi(
			routes(EDITOR, undefined, {
				[`POST ${MEMBER_TERMS_PATH}`]: {
					status: 201,
					body: envelope(MEMBER_TERMS),
				},
			})
		);
		const user = userEvent.setup();
		const card = await open(EDITING);

		await user.click(
			await within(card).findByRole("button", { name: "Change…" })
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Change employment terms",
		});
		expect(dialog).toHaveTextContent(
			"Changes start on a Monday after their first terms (1 Mar 2025)."
		);
		await user.click(within(dialog).getByRole("button", { name: /^Terms/ }));
		await user.click(
			await screen.findByRole("option", { name: "Five-day week, 44 h" })
		);
		expect(dialog).toHaveTextContent(
			"Full-time, 5 days a week, 44 h (8 h 48 min a day)."
		);
		// Contracted hours wait behind their question until asked for.
		expect(
			within(dialog).queryByLabelText("Contracted hours a week")
		).toBeNull();
		await user.click(
			within(dialog).getByRole("button", {
				name: "Contracted for fewer hours than the terms?",
			})
		);
		expect(dialog).toHaveTextContent(
			"The terms give 44 h a week. Leave empty to use the terms’ hours."
		);
		await user.type(
			within(dialog).getByLabelText("Contracted hours a week"),
			"20"
		);
		// Full-time or part-time follows the terms, so nothing is compared with an employment type.
		expect(dialog).not.toHaveTextContent("Their employment type");
		await user.click(
			within(dialog).getByRole("button", { name: "Change terms" })
		);

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).toBeNull();
		});
		const body = calls.find(
			(call) => call.method === "POST" && call.path === MEMBER_TERMS_PATH
		)?.body as {
			employmentTermsId: string;
			effectiveFrom: string;
			contractedWeekMinutes: number;
		};
		expect(body.employmentTermsId).toBe(FIVE_DAY_WEEK.id);
		expect(body.contractedWeekMinutes).toBe(1200);
		expect(new Date(`${body.effectiveFrom}T00:00:00`).getDay()).toBe(1);
		expect(
			await screen.findByText(/^Employment terms changed from /)
		).toBeVisible();
		// The dialog's submit stays inside it: Edit profile's own form around the row is not saved.
		expect(
			calls.some((call) => call.method === "PUT" && call.path === PROFILE)
		).toBe(false);
	});

	it("explain a refusal on the field it is about", async () => {
		stubApi(
			routes(EDITOR, undefined, {
				[`POST ${MEMBER_TERMS_PATH}`]: problemReply(
					409,
					"EMPLOYMENT_TERMS_CHANGE_EXISTS"
				),
			})
		);
		const user = userEvent.setup();
		const card = await open(EDITING);

		await user.click(
			await within(card).findByRole("button", { name: "Change…" })
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Change employment terms",
		});
		await user.click(within(dialog).getByRole("button", { name: /^Terms/ }));
		await user.click(
			await screen.findByRole("option", { name: "Five-day week, 44 h" })
		);
		await user.click(
			within(dialog).getByRole("button", { name: "Change terms" })
		);

		expect(
			await within(dialog).findByText(
				"They already have a change on this date. Correct that entry instead."
			)
		).toBeVisible();
	});

	it("open with no terms chosen, their terms now said above, and ask for terms before sending", async () => {
		const calls = stubApi(routes(EDITOR));
		const user = userEvent.setup();
		const card = await open(EDITING);

		await user.click(
			await within(card).findByRole("button", { name: "Change…" })
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Change employment terms",
		});
		expect(dialog).toHaveTextContent("Now: Six-day shift, 12 h");
		expect(
			within(dialog).getByRole("button", { name: /^Terms/ })
		).toHaveTextContent("Choose terms");
		await user.click(
			within(dialog).getByRole("button", { name: "Change terms" })
		);

		expect(await within(dialog).findByText("Choose the terms.")).toBeVisible();
		expect(
			calls.some(
				(call) => call.method === "POST" && call.path === MEMBER_TERMS_PATH
			)
		).toBe(false);
	});

	it("refuse a change to the terms they already hold from that date, and send nothing", async () => {
		const calls = stubApi(routes(EDITOR));
		const user = userEvent.setup();
		const card = await open(EDITING);

		await user.click(
			await within(card).findByRole("button", { name: "Change…" })
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Change employment terms",
		});
		await user.click(within(dialog).getByRole("button", { name: /^Terms/ }));
		await user.click(
			await screen.findByRole("option", { name: "Six-day shift, 12 h" })
		);
		await user.click(
			within(dialog).getByRole("button", { name: "Change terms" })
		);

		expect(
			await within(dialog).findByText(
				"They already hold these terms from that date. Choose different terms, or close this."
			)
		).toBeVisible();
		expect(
			calls.some(
				(call) => call.method === "POST" && call.path === MEMBER_TERMS_PATH
			)
		).toBe(false);
	});

	it("list their history, cancel a change ahead, and correct an entry", async () => {
		const calls = stubApi(
			routes(EDITOR, undefined, {
				[`DELETE ${MEMBER_TERMS_PATH}/entry-upcoming`]: { status: 204 },
				[`PUT ${MEMBER_TERMS_PATH}/entry-first`]: {
					status: 200,
					body: envelope(MEMBER_TERMS),
				},
			})
		);
		const user = userEvent.setup();
		const card = await open(EDITING);

		await user.click(
			await within(card).findByRole("button", { name: "History" })
		);
		const history = await screen.findByRole("dialog", {
			name: "Employment terms history",
		});
		const rows = within(history).getAllByRole("row");
		expect(rows[1]).toHaveTextContent("4 Jan 2027Scheduled");
		expect(rows[1]).toHaveTextContent("Lee Mei · 5 Nov 2026");
		expect(rows[2]).toHaveTextContent("Imported · 4 Nov 2026");

		await user.click(
			within(history).getByRole("button", {
				name: "Cancel the change from 4 Jan 2027",
			})
		);
		const confirm = await screen.findByRole("dialog", {
			name: "Cancel the change to Five-day week, 44 h from 4 Jan 2027?",
		});
		await user.click(
			within(confirm).getByRole("button", { name: "Cancel change" })
		);
		expect(await screen.findByText("Change cancelled.")).toBeVisible();
		expect(
			calls.some(
				(call) =>
					call.method === "DELETE" && call.path.endsWith("/entry-upcoming")
			)
		).toBe(true);

		const reopened = await screen.findByRole("dialog", {
			name: "Employment terms history",
		});
		await user.click(
			within(reopened).getByRole("button", {
				name: "Correct the entry from 1 Mar 2025",
			})
		);
		const correct = await screen.findByRole("dialog", {
			name: "Correct employment terms",
		});
		// The first entry may move to any day while it stays first; a hire date edit doesn't move it.
		expect(correct).toHaveTextContent(
			"Their first terms start on the day they joined. You can move that day as long as it stays before any later change; editing their hire date doesn’t move it."
		);
		await user.click(
			within(correct).getByRole("button", { name: "Save correction" })
		);
		expect(await screen.findByText("Entry corrected.")).toBeVisible();
		expect(
			calls.find(
				(call) => call.method === "PUT" && call.path.endsWith("/entry-first")
			)?.body
		).toMatchObject({
			employmentTermsId: SIX_DAY_SHIFT.id,
			effectiveFrom: "2025-03-01",
		});
	});
});

describe("Correcting an entry on terms deactivated since", () => {
	it("keeps them chosen, marked inactive", async () => {
		stubApi(
			routes(EDITOR, {
				status: 200,
				body: envelope({
					...MEMBER_TERMS,
					history: [
						{
							...MEMBER_TERMS.history[0]!,
							termsId: "terms-retired",
							termsName: "Night guards",
						},
						MEMBER_TERMS.history[1],
					],
				}),
			})
		);
		const user = userEvent.setup();
		const card = await open(EDITING);

		await user.click(
			await within(card).findByRole("button", { name: "History" })
		);
		const history = await screen.findByRole("dialog", {
			name: "Employment terms history",
		});
		await user.click(
			within(history).getByRole("button", {
				name: "Correct the entry from 4 Jan 2027",
			})
		);
		const correct = await screen.findByRole("dialog", {
			name: "Correct employment terms",
		});
		expect(
			within(correct).getByRole("button", { name: /^Terms/ })
		).toHaveTextContent("Night guards (inactive)");
	});
});

describe("My employment terms", () => {
	it("stay quiet on My profile when they can't be read yet", async () => {
		stubApi({
			"POST /api/v1/public/sessions/refreshes": accessPassReply(),
			"GET /api/v1/me": currentUserReply(),
			"GET /api/v1/me/workspace": workspaceReply([]),
			[`GET ${COMPANY}/me/profile`]: {
				status: 200,
				body: envelope({ ...kent, membershipId: "m-c-1" }),
			},
		});
		const card = await open("/me/profile");

		expect(
			await within(card).findByText(
				"Your employment terms aren’t available yet."
			)
		).not.toHaveClass("text-error-700");
	});

	it("show read-only on My profile, with nothing granted", async () => {
		stubApi({
			"POST /api/v1/public/sessions/refreshes": accessPassReply(),
			"GET /api/v1/me": currentUserReply(),
			"GET /api/v1/me/workspace": workspaceReply([]),
			[`GET ${COMPANY}/me/profile`]: {
				status: 200,
				body: envelope({ ...kent, membershipId: "m-c-1" }),
			},
			[`GET ${COMPANY}/me/employment-terms`]: {
				status: 200,
				body: envelope({
					inForce: MEMBER_TERMS.inForce,
					reference: MEMBER_TERMS.reference,
				}),
			},
		});
		const card = await open("/me/profile");

		expect(await within(card).findByText("Six-day shift, 12 h")).toBeVisible();
		expect(card).toHaveTextContent("Since 1 Mar 2025");
		expect(within(card).queryByRole("button")).toBeNull();
		expect(within(card).queryByRole("link")).toBeNull();
	});
});
