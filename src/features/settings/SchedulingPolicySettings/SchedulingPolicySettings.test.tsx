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
import {
	BRANCH_POLICY_FIXTURE,
	COMPANY_CONSTRAINT_FIXTURES,
	CONSTRAINT_OPTIONS_RESPONSE,
	DEPARTMENTS_POLICY_FIXTURE,
	WEEKLY_RULE_FIXTURE,
} from "@/features/scheduling/constraints/fixtures";

const REFRESH = "POST /api/v1/public/sessions/refreshes";
const ME = "GET /api/v1/me";
const WORKSPACE = "GET /api/v1/me/workspace";
const POLICY = "/api/v1/companies/c-1/scheduling-policy";
const READ_AND_UPDATE = ["scheduling_policy:read", "scheduling_policy:update"];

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

const routes = (
	permissions: Array<string>,
	extra: Record<string, StubReply | Array<StubReply>> = {}
): Record<string, StubReply | Array<StubReply>> => ({
	[REFRESH]: accessPassReply(),
	[ME]: currentUserReply(),
	[WORKSPACE]: {
		status: 200,
		body: envelope(companyWideWorkspace(permissions)),
	},
	[`GET ${POLICY}/constraints`]: {
		status: 200,
		body: envelope(COMPANY_CONSTRAINT_FIXTURES),
	},
	[`GET ${POLICY}/constraint-options`]: {
		status: 200,
		body: envelope(CONSTRAINT_OPTIONS_RESPONSE),
	},
	...extra,
});

const open = async (
	entry = "/settings?section=scheduling"
): Promise<HTMLElement> => {
	app = await openApp(entry);
	renderAuthApp(app);
	return screen.findByRole("region", { name: "Work policy" });
};

describe("SchedulingPolicySettings", () => {
	it("lists the company's constraints as sentences with their locks", async () => {
		stubApi(routes(READ_AND_UPDATE));
		const panel = await open();

		// The constraints, one section per purpose.
		await within(panel).findAllByRole("listitem");
		const table = panel;
		const rest = within(table).getByRole("listitem", { name: /Company rest/ });
		expect(rest).toHaveTextContent(
			"Must Everyone gets at least 11 hours off between shifts.Whole company"
		);
		expect(rest).toHaveTextContent("Always applies");
		expect(
			within(table).getByRole("listitem", { name: /Company weekends/ })
		).toHaveTextContent("Ticked by default");
		expect(
			within(panel).getByRole("button", { name: "Add constraint" })
		).toBeVisible();
	});

	it("tags an If possible constraint in its own tone", async () => {
		const [rest, ...others] = COMPANY_CONSTRAINT_FIXTURES;
		stubApi(
			routes(READ_AND_UPDATE, {
				[`GET ${POLICY}/constraints`]: {
					status: 200,
					body: envelope([{ ...rest!, requirement: "SHOULD" }, ...others]),
				},
			})
		);
		const panel = await open();

		// The constraints, one section per purpose.
		await within(panel).findAllByRole("listitem");
		const table = panel;
		const restRow = within(table).getByRole("listitem", {
			name: /Company rest/,
		});
		for (const tag of within(restRow).getAllByText("If possible"))
			expect(tag).toHaveClass("bg-warning-100");
	});

	it("folds a section from its heading to its gist, saying in the error tone how many need attention", async () => {
		const user = userEvent.setup();
		const [rest, ...others] = COMPANY_CONSTRAINT_FIXTURES;
		const brokenRest = {
			...rest!,
			values: rest!.values.map((value) => ({
				...value,
				problem: "UNAVAILABLE" as const,
			})),
		};
		stubApi(
			routes(READ_AND_UPDATE, {
				[`GET ${POLICY}/constraints`]: {
					status: 200,
					body: envelope([brokenRest, ...others]),
				},
			})
		);
		const panel = await open();

		const restRow = await within(panel).findByRole("listitem", {
			name: /Company rest/,
		});
		const section = restRow.closest("section")!;
		const heading = within(
			within(section).getByRole("heading", { level: 3 })
		).getByRole("button");
		expect(heading).toHaveAttribute("aria-expanded", "true");
		await user.click(heading);

		expect(heading).toHaveAttribute("aria-expanded", "false");
		expect(
			within(panel).queryByRole("listitem", { name: /Company rest/ })
		).toBeNull();
		expect(within(section).getByText(/1 needs attention/)).toHaveClass(
			"text-error-700"
		);
	});

	it("says where each constraint applies", async () => {
		stubApi(
			routes(READ_AND_UPDATE, {
				[`GET ${POLICY}/constraints`]: {
					status: 200,
					body: envelope([
						...COMPANY_CONSTRAINT_FIXTURES,
						DEPARTMENTS_POLICY_FIXTURE,
						BRANCH_POLICY_FIXTURE,
					]),
				},
			})
		);
		const panel = await open();

		// The constraints, one section per purpose.
		await within(panel).findAllByRole("listitem");
		const table = panel;
		expect(
			within(table).getByRole("listitem", { name: /Company rest/ })
		).toHaveTextContent("Whole company");
		expect(
			within(table).getByRole("listitem", { name: /Kitchen and Bar rest/ })
		).toHaveTextContent("Bar, Kitchen");
		expect(
			within(table).getByRole("listitem", { name: /Orchard weekends/ })
		).toHaveTextContent("Orchard (branch)");
	});

	it("adds a constraint for chosen departments", async () => {
		const calls = stubApi(
			routes(READ_AND_UPDATE, {
				[`POST ${POLICY}/constraints`]: {
					status: 201,
					body: envelope(DEPARTMENTS_POLICY_FIXTURE),
				},
			})
		);
		const user = userEvent.setup();
		const panel = await open();

		await user.click(
			await within(panel).findByRole("button", { name: "Add constraint" })
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Add constraint",
		});
		// On duty throughout is retired (ADR-0128 in the API): neither the kind nor its group is offered.
		expect(
			within(dialog).queryByRole("radio", { name: /Someone on duty/ })
		).toBeNull();
		expect(
			within(dialog).queryByRole("radiogroup", { name: "On duty throughout" })
		).toBeNull();
		await user.click(
			within(dialog).getByRole("radio", { name: "Rest between shifts" })
		);
		await user.click(within(dialog).getByRole("button", { name: "Continue" }));
		const name = within(dialog).getByRole("textbox", { name: /^Name/ });
		await user.clear(name);
		await user.type(name, "Rest");
		await user.click(
			within(dialog).getByRole("radio", { name: "Chosen departments" })
		);
		await user.click(
			within(dialog).getByRole("button", { name: /^Chosen departments/ })
		);
		await user.click(await screen.findByRole("option", { name: "Front" }));
		await user.keyboard("{Escape}");
		await user.type(
			within(dialog).getByRole("spinbutton", { name: /^Hours off/ }),
			"11"
		);
		await user.click(
			within(dialog).getByRole("button", { name: "Add constraint" })
		);

		await waitFor(() => {
			expect(
				calls.find(
					(call) =>
						call.method === "POST" && call.path === `${POLICY}/constraints`
				)?.body
			).toMatchObject({
				appliesToBranchIds: [],
				appliesToDepartmentIds: ["d-3"],
			});
		});
	});

	it("shows the weekly rule as always applying, to edit but never delete", async () => {
		stubApi(
			routes(READ_AND_UPDATE, {
				[`GET ${POLICY}/constraints`]: {
					status: 200,
					body: envelope([...COMPANY_CONSTRAINT_FIXTURES, WEEKLY_RULE_FIXTURE]),
				},
			})
		);
		const panel = await open();

		// The constraints, one section per purpose.
		await within(panel).findAllByRole("listitem");
		const table = panel;
		const weekly = within(table).getByRole("listitem", {
			name: /Rest days each week/,
		});
		expect(weekly).toHaveTextContent(
			"Must Every full-timer has at least 1 Rest day each week.Whole company"
		);
		await waitFor(() => {
			expect(weekly).toHaveTextContent("Required by law");
		});
		expect(weekly).not.toHaveTextContent("Always applies");
		expect(
			within(weekly).getByRole("button", { name: "Edit Rest days each week" })
		).toBeVisible();
		expect(
			within(weekly).queryByRole("button", {
				name: "Delete Rest days each week",
			})
		).toBeNull();
		expect(
			within(table).getByRole("button", { name: "Delete Company rest" })
		).toBeVisible();
	});

	it("lists no row until the constraint types are read, so the weekly rule never shows Delete", async () => {
		const calls = stubApi(
			routes(READ_AND_UPDATE, {
				[`GET ${POLICY}/constraints`]: {
					status: 200,
					body: envelope([WEEKLY_RULE_FIXTURE]),
				},
			})
		);
		// The constraint types never answer.
		const answer = globalThis.fetch;
		vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
			url.includes("/constraint-options")
				? new Promise<Response>(() => {})
				: answer(url, init)
		);
		const panel = await open();

		await waitFor(() => {
			expect(
				calls.some(
					(call) =>
						call.method === "GET" && call.path === `${POLICY}/constraints`
				)
			).toBe(true);
		});
		expect(
			await within(panel).findByText("Loading the work policy…")
		).toBeVisible();
		expect(
			within(panel).queryByRole("listitem", { name: /Rest days each week/ })
		).toBeNull();
		expect(
			within(panel).queryByRole("button", {
				name: "Delete Rest days each week",
			})
		).toBeNull();
	});

	it("edits the weekly rule's comparison, number and its one day type", async () => {
		const calls = stubApi(
			routes(READ_AND_UPDATE, {
				[`GET ${POLICY}/constraints`]: {
					status: 200,
					body: envelope([WEEKLY_RULE_FIXTURE]),
				},
				[`PUT ${POLICY}/constraints/weekly-rest`]: {
					status: 200,
					body: envelope(WEEKLY_RULE_FIXTURE),
				},
			})
		);
		const user = userEvent.setup();
		const panel = await open();

		await user.click(
			await within(panel).findByRole("button", {
				name: "Edit Rest days each week",
			})
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Edit constraint",
		});
		expect(within(dialog).queryByRole("button", { name: /^Lock/ })).toBeNull();
		expect(
			within(dialog).queryByRole("button", { name: /^Status/ })
		).toBeNull();
		expect(
			within(dialog).queryByRole("radiogroup", { name: /Applies to/ })
		).toBeNull();
		expect(
			within(dialog).getByRole("button", { name: /^Day types/ })
		).toBeEnabled();
		const days = within(dialog).getByRole("spinbutton", {
			name: /^Days each week/,
		});
		await user.clear(days);
		await user.type(days, "2");
		await user.click(within(dialog).getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(
				calls.find(
					(call) =>
						call.method === "PUT" &&
						call.path === `${POLICY}/constraints/weekly-rest`
				)?.body
			).toMatchObject({
				type: "DAY_TYPE_DAYS_PER_WEEK",
				status: "ACTIVE",
				lock: "LOCKED",
				values: [
					{ field: "COMPARISON", value: "AT_LEAST" },
					{ field: "DAY_TYPE_COUNT", value: "2" },
					{ field: "DAY_TYPE", value: "REST" },
				],
				appliesToBranchIds: [],
				appliesToDepartmentIds: [],
			});
		});
	});

	it("offers no changes without scheduling_policy:update", async () => {
		stubApi(routes(["scheduling_policy:read"]));
		const panel = await open();

		await within(panel).findAllByRole("listitem");
		expect(within(panel).queryByRole("button", { name: /^Add/ })).toBeNull();
		expect(
			within(panel).queryByRole("button", { name: /^(Edit|Delete) / })
		).toBeNull();
	});

	it("adds a constraint with the lock chosen", async () => {
		const calls = stubApi(
			routes(READ_AND_UPDATE, {
				[`POST ${POLICY}/constraints`]: {
					status: 201,
					body: envelope(COMPANY_CONSTRAINT_FIXTURES[0]),
				},
			})
		);
		const user = userEvent.setup();
		const panel = await open();

		await user.click(
			await within(panel).findByRole("button", { name: "Add constraint" })
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Add constraint",
		});
		await user.click(
			within(dialog).getByRole("radio", { name: "Rest between shifts" })
		);
		await user.click(within(dialog).getByRole("button", { name: "Continue" }));
		const name = within(dialog).getByRole("textbox", { name: /^Name/ });
		await user.clear(name);
		await user.type(name, "Rest");
		await user.type(
			within(dialog).getByRole("spinbutton", { name: /^Hours off/ }),
			"11"
		);
		await user.click(
			within(dialog).getByRole("button", { name: "Add constraint" })
		);

		await waitFor(() => {
			expect(
				calls.find(
					(call) =>
						call.method === "POST" && call.path === `${POLICY}/constraints`
				)?.body
			).toMatchObject({
				name: "Rest",
				type: "REST_BETWEEN_SHIFTS",
				lock: "LOCKED",
				values: [{ field: "REST_HOURS", value: "11" }],
				appliesToBranchIds: [],
				appliesToDepartmentIds: [],
			});
		});
	});

	it("saves an edit with its lock", async () => {
		const calls = stubApi(
			routes(READ_AND_UPDATE, {
				[`PUT ${POLICY}/constraints/company-rest`]: {
					status: 200,
					body: envelope(COMPANY_CONSTRAINT_FIXTURES[0]),
				},
			})
		);
		const user = userEvent.setup();
		const panel = await open();

		await user.click(
			await within(panel).findByRole("button", { name: "Edit Company rest" })
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Edit constraint",
		});
		const rest = within(dialog).getByRole("spinbutton", { name: /^Hours off/ });
		await user.clear(rest);
		await user.type(rest, "12");
		await user.click(within(dialog).getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(
				calls.find(
					(call) =>
						call.method === "PUT" &&
						call.path === `${POLICY}/constraints/company-rest`
				)?.body
			).toMatchObject({
				name: "Company rest",
				type: "REST_BETWEEN_SHIFTS",
				lock: "LOCKED",
				values: [{ field: "REST_HOURS", value: "12" }],
			});
		});
		expect(
			await screen.findByText("Work policy constraint saved")
		).toBeVisible();
	});

	it("words a second constraint of one type as the company's", async () => {
		stubApi(
			routes(READ_AND_UPDATE, {
				[`POST ${POLICY}/constraints`]: problemReply(
					409,
					"CONSTRAINT_TYPE_ALREADY_USED"
				),
			})
		);
		const user = userEvent.setup();
		const panel = await open();

		await user.click(
			await within(panel).findByRole("button", { name: "Add constraint" })
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Add constraint",
		});
		await user.click(
			within(dialog).getByRole("radio", { name: "Rest between shifts" })
		);
		await user.click(within(dialog).getByRole("button", { name: "Continue" }));
		const name = within(dialog).getByRole("textbox", { name: /^Name/ });
		await user.clear(name);
		await user.type(name, "Rest");
		await user.type(
			within(dialog).getByRole("spinbutton", { name: /^Hours off/ }),
			"12"
		);
		await user.click(
			within(dialog).getByRole("button", { name: "Add constraint" })
		);

		expect(
			await within(dialog).findByText(
				"The company already has a constraint of this type. Edit that one instead."
			)
		).toBeVisible();
	});

	it("says the policy is not the person's to see when the API refuses it", async () => {
		stubApi(
			routes(["scheduling_policy:read"], {
				[`GET ${POLICY}/constraints`]: problemReply(
					403,
					"AUTHORIZATION_DENIED"
				),
			})
		);
		const panel = await open();

		expect(
			await within(panel).findByText(
				"You don’t have permission to see the work policy."
			)
		).toBeVisible();
		expect(within(panel).queryByRole("alert")).toBeNull();
	});

	it("alerts when the policy fails to load (a refusal that is not retried)", async () => {
		stubApi(
			routes(["scheduling_policy:read"], {
				[`GET ${POLICY}/constraints`]: problemReply(404, "COMPANY_NOT_FOUND"),
			})
		);
		const panel = await open();

		expect(await within(panel).findByRole("alert")).toHaveTextContent(
			"We couldn’t load the work policy. Try again."
		);
	});

	it("opens from a link without scheduling_policy:read, to say so", async () => {
		const calls = stubApi(routes([]));
		const panel = await open();

		expect(panel).toHaveTextContent(
			"You don’t have permission to see the work policy."
		);
		expect(calls.some((call) => call.path === `${POLICY}/constraints`)).toBe(
			false
		);
	});

	describe("a rule named by the address", () => {
		/** Company rest, under the UUID an advisory's link names it by. */
		const RULE_ID = "5d11a350-0928-4eab-8367-845c063bab2f";
		const [rest, ...others] = COMPANY_CONSTRAINT_FIXTURES;
		const linkedRoutes = (
			permissions: Array<string>
		): Record<string, StubReply | Array<StubReply>> =>
			routes(permissions, {
				[`GET ${POLICY}/constraints`]: {
					status: 200,
					body: envelope([{ ...rest!, constraintId: RULE_ID }, ...others]),
				},
			});

		it("opens that rule for editing once listed, and cleans the address on close", async () => {
			stubApi(linkedRoutes(READ_AND_UPDATE));
			const user = userEvent.setup();
			await open(`/settings?section=scheduling&rule=${RULE_ID}`);

			const dialog = await screen.findByRole("dialog", {
				name: "Edit constraint",
			});
			expect(
				within(dialog).getByRole("textbox", { name: /^Name/ })
			).toHaveValue("Company rest");

			await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

			await waitFor(() => {
				expect(app?.router.state.location.search).toEqual({
					section: "scheduling",
				});
			});
			expect(
				screen.queryByRole("dialog", { name: "Edit constraint" })
			).not.toBeInTheDocument();
		});

		it("does nothing for an id the list does not hold", async () => {
			stubApi(linkedRoutes(READ_AND_UPDATE));
			const panel = await open(
				"/settings?section=scheduling&rule=0b0e7a3c-4f5d-4e8a-9c1b-2d3e4f5a6b7c"
			);

			await within(panel).findByRole("listitem", { name: /Company rest/ });
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});

		it("ignores a value that is not a UUID, even when a rule has that id", async () => {
			// The fixtures' Company rest is listed under the id `company-rest`.
			stubApi(routes(READ_AND_UPDATE));
			const panel = await open(
				"/settings?section=scheduling&rule=company-rest"
			);

			await within(panel).findByRole("listitem", { name: /Company rest/ });
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});

		it("opens nothing for someone who may not change the policy, as its rows offer no Edit", async () => {
			stubApi(linkedRoutes(["scheduling_policy:read"]));
			const panel = await open(`/settings?section=scheduling&rule=${RULE_ID}`);

			await within(panel).findByRole("listitem", { name: /Company rest/ });
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});
	});

	it("removes a constraint once confirmed", async () => {
		const calls = stubApi(
			routes(READ_AND_UPDATE, {
				[`DELETE ${POLICY}/constraints/company-rest`]: { status: 204 },
			})
		);
		const user = userEvent.setup();
		const panel = await open();

		await user.click(
			await within(panel).findByRole("button", { name: "Delete Company rest" })
		);
		const confirm = await screen.findByRole("dialog", {
			name: "Remove Company rest?",
		});
		await user.click(within(confirm).getByRole("button", { name: "Remove" }));

		await waitFor(() => {
			expect(
				calls.some(
					(call) =>
						call.method === "DELETE" &&
						call.path === `${POLICY}/constraints/company-rest`
				)
			).toBe(true);
		});
	});
});
