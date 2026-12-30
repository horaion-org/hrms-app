import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { effectiveWorkspace } from "@/common/testing/effectiveWorkspace";
import {
	envelope,
	problemReply,
	stubApi,
	type StubReply,
} from "@/common/testing/stubApi";
import { authTestI18n } from "@/features/auth/testingI18n";
import { storyCompany } from "@/features/people/storyCompany";
import { readinessFixture } from "@/features/scheduling/readiness/fixtures";
import {
	returnLinkOf,
	type ReturnLink,
} from "@/features/scheduling/readiness/readinessCopy";
import { ConstraintsTab } from "@/features/scheduling/constraints/ConstraintsTab";
import {
	COMPANY_CONSTRAINT_FIXTURES,
	CONSTRAINT_FIXTURES,
	CONSTRAINT_OPTIONS_RESPONSE,
	DAYS_LIMIT_FIXTURE,
	STAFFING_MUST_FIXTURES,
} from "@/features/scheduling/constraints/fixtures";
import { scheduleFixture } from "@/features/scheduling/schedules/fixtures";
import { SCHEDULING_UNIT_RULES } from "@/features/scheduling/schedules/schedulesUnitRules";
import type { Workspace } from "@/features/workspace/api";
import {
	resolveWorkspaceUnits,
	type UnitSelection,
} from "@/features/workspace/unitSelection";

type Branches = Workspace["companies"][number]["branches"];

const COMPANY = "/api/v1/companies/c-1";
const COMPANY_CONSTRAINTS = `GET ${COMPANY}/constraints`;
const KITCHEN = `${COMPANY}/branches/b-1/departments/d-1`;

/** Orchard (b-1) with Kitchen (d-1) and Bar (d-2); Tampines (b-2) with Front (d-3). Keys at a unit as `held` names them. */
const branches = (held: Record<string, Array<string>> = {}): Branches => {
	const department = (
		uuid: string,
		name: string
	): Branches[number]["departments"][number] => ({
		uuid,
		name,
		status: "ACTIVE",
		permissions: held[uuid] ?? [],
	});
	return [
		{
			uuid: "b-1",
			name: "Orchard",
			status: "ACTIVE",
			country: "SG",
			permissions: [],
			departments: [department("d-1", "Kitchen"), department("d-2", "Bar")],
		},
		{
			uuid: "b-2",
			name: "Tampines",
			status: "ACTIVE",
			country: "SG",
			permissions: [],
			departments: [department("d-3", "Front")],
		},
	];
};

/** The locked Company rest, then Kitchen's Morning cover and Bar's Closing supervisor, all at Orchard. */
const companyRest = COMPANY_CONSTRAINT_FIXTURES[0]!;
const kitchenCover = {
	...CONSTRAINT_FIXTURES[2]!,
	departmentName: "Kitchen",
	branchName: "Orchard",
};
/** Kitchen's live rule asking `comparison` `headcount` Duty Managers (jt-dm) on Breakfast Prep. */
const dutyCover = (
	headcount: string,
	comparison = "AT_LEAST",
	name = "Duty cover"
): typeof kitchenCover => ({
	...kitchenCover,
	constraintId: "duty-cover",
	name,
	values: [
		{ field: "COMPARISON", value: comparison, name: null, problem: null },
		{ field: "HEADCOUNT", value: headcount, name: null, problem: null },
		{ field: "JOB_TITLE", value: "jt-dm", name: "Duty Manager", problem: null },
		{
			field: "SHIFT",
			value: "breakfast-prep",
			name: "Breakfast Prep",
			problem: null,
		},
	],
});

/** The rule with its shift gone: a roster can't use it until it is fixed. */
const withShiftGone = (
	constraint: ReturnType<typeof dutyCover>
): ReturnType<typeof dutyCover> => ({
	...constraint,
	values: constraint.values.map((value) =>
		value.field === "SHIFT" ? { ...value, problem: "UNAVAILABLE" } : value
	),
});

/** How many times the live job titles read was asked for in this test. */
let jobTitleReads = 0;

/** The live job titles read: two people hold Duty Manager in Kitchen. */
const TWO_DUTY_MANAGERS = {
	[`GET ${COMPANY}/job-titles`]: (): StubReply => {
		jobTitleReads += 1;
		return {
			status: 200,
			body: envelope({
				content: [
					{
						jobTitleId: "jt-dm",
						branchId: "b-1",
						branchName: "Orchard",
						departmentId: "d-1",
						departmentName: "Kitchen",
						name: "Duty Manager",
						description: null,
						status: "ACTIVE",
						holderCount: 2,
					},
				],
				page: { totalElements: 1 },
			}),
		};
	},
};

const barSupervisor = {
	...CONSTRAINT_FIXTURES[0]!,
	departmentId: "d-2",
	departmentName: "Bar",
	branchName: "Orchard",
};

const ok = (body: unknown): StubReply => ({
	status: 200,
	body: envelope(body),
});

beforeEach(() => {
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
	jobTitleReads = 0;
	// The router scrolls to the top on load, which jsdom does not implement.
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	// Sections a test folded are remembered; each test starts with none.
	window.localStorage.clear();
});
afterEach(() => {
	resetApiClient();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

/**
 * Renders the tab in company c-1 for the `requested` units, holding
 * `permissions` company-wide and `held` per unit.
 */
const show = ({
	permissions = [],
	held = {},
	requested = {},
	onDepartmentChange = vi.fn(),
	returnTo,
}: {
	permissions?: Array<string>;
	held?: Record<string, Array<string>>;
	requested?: UnitSelection;
	onDepartmentChange?: (department: string | undefined) => void;
	returnTo?: ReturnLink;
}): void => {
	const units = resolveWorkspaceUnits(
		effectiveWorkspace({
			companies: [
				{ uuid: "c-1", name: "c-1", permissions, branches: branches(held) },
			],
		}),
		"c-1",
		["constraint:read"],
		requested,
		SCHEDULING_UNIT_RULES
	);
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	const Story = (): ReactElement => (
		<ConstraintsTab
			companyId="c-1"
			returnTo={returnTo}
			units={units}
			onDepartmentChange={onDepartmentChange}
		/>
	);
	render(
		<I18nextProvider i18n={authTestI18n}>
			<QueryClientProvider client={client}>
				{storyCompany(
					client,
					"c-1",
					branches(held)
				)(Story, {
					parameters: { permissions },
				} as never)}
			</QueryClientProvider>
		</I18nextProvider>
	);
};

/** Kitchen chosen in the Filters, under Orchard. */
const KITCHEN_ONLY: UnitSelection = {
	branchId: "b-1",
	departmentId: "d-1",
};

/** Opens the folded section of the company's constraints. */
const showCompany = async (
	user: ReturnType<typeof userEvent.setup>
): Promise<void> => {
	await user.click(
		await screen.findByRole("button", { name: /^Set by the company/ })
	);
};

describe("ConstraintsTab", () => {
	it("given_everyDepartment_when_listed_then_foldsTheCompanysRowsAndShowsOnceForTheWholeCompanyWithoutActions", async () => {
		const user = userEvent.setup();
		stubApi({
			[COMPANY_CONSTRAINTS]: ok([companyRest, kitchenCover, barSupervisor]),
		});
		show({
			permissions: [
				"constraint:read",
				"constraint:update",
				"constraint:delete",
			],
		});

		expect(
			await screen.findByText("1 company constraint applies here.")
		).toBeVisible();
		await showCompany(user);
		const company = screen.getByRole("listitem", { name: /Company rest/ });
		expect(
			screen.getAllByRole("listitem", { name: /Company rest/ })
		).toHaveLength(1);
		expect(company).toHaveTextContent("Whole company");
		expect(within(company).queryByRole("button")).toBeNull();
		expect(
			screen.getByRole("listitem", { name: /Closing supervisor/ })
		).toHaveTextContent("Bar");
		expect(
			screen.getByText(
				"How each department is staffed and rested, by what each constraint decides. The company’s work policy comes last."
			)
		).toBeVisible();
	});

	it("given_oneDepartment_when_makingACompanyConstraintStricter_then_opensTheReplaceDialogThere", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([companyRest, kitchenCover]),
			[`GET ${KITCHEN}/constraint-options`]: ok(CONSTRAINT_OPTIONS_RESPONSE),
		});
		show({
			permissions: ["constraint:read", "constraint:create"],
			requested: KITCHEN_ONLY,
		});

		await showCompany(user);
		const makeStricter = screen.getByRole("button", {
			name: "Make Company rest stricter here",
		});
		await user.click(makeStricter);

		const dialog = await screen.findByRole("dialog", {
			name: "Set for this department",
		});
		expect(dialog).toHaveAccessibleDescription("Orchard › Kitchen");
		expect(calls.map((call) => call.path)).toContain(`${KITCHEN}/constraints`);
	});

	it("given_oneDepartmentWhoseCompanySetsRest_when_restIsChosenInAdd_then_opensTheCompanysRuleToChangeHere", async () => {
		const user = userEvent.setup();
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([companyRest, kitchenCover]),
			[`GET ${KITCHEN}/constraint-options`]: ok(CONSTRAINT_OPTIONS_RESPONSE),
		});
		show({
			permissions: ["constraint:read", "constraint:create"],
			requested: KITCHEN_ONLY,
		});

		await user.click(
			await screen.findByRole("button", { name: "Add constraint" })
		);
		const rest = await screen.findByRole("radio", {
			name: "Rest between shifts",
		});
		expect(rest).toHaveAccessibleDescription(/Set by the company/);
		await user.click(rest);

		const dialog = await screen.findByRole("dialog", {
			name: "Set for this department",
		});
		expect(
			within(dialog).getByText(
				"Company rest is set by the company and locked. You can only make it stricter here."
			)
		).toBeVisible();
	});

	it("given_oneDepartmentThatReplacedTheCompanysRest_when_adding_then_restIsDisabledWithWhy", async () => {
		const user = userEvent.setup();
		const kitchenRest = {
			...companyRest,
			constraintId: "kitchen-rest",
			name: "Kitchen rest",
			level: "DEPARTMENT" as const,
			departmentId: "d-1",
			departmentName: "Kitchen",
			branchId: "b-1",
			branchName: "Orchard",
			lock: null,
			overridesConstraintId: companyRest.constraintId,
		};
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([
				{ ...companyRest, overriddenByConstraintId: kitchenRest.constraintId },
				kitchenRest,
			]),
			[`GET ${KITCHEN}/constraint-options`]: ok(CONSTRAINT_OPTIONS_RESPONSE),
		});
		show({
			permissions: ["constraint:read", "constraint:create"],
			requested: KITCHEN_ONLY,
		});

		await user.click(
			await screen.findByRole("button", { name: "Add constraint" })
		);
		const rest = await screen.findByRole("radio", {
			name: "Rest between shifts",
		});
		expect(rest).toBeDisabled();
		expect(rest).toHaveAccessibleDescription(
			/this department already has its own version in the list/
		);
	});

	it("given_oneDepartment_when_listed_then_aRuleForFullTimersSaysSo", async () => {
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([companyRest, DAYS_LIMIT_FIXTURE]),
			[`GET ${KITCHEN}/constraint-options`]: ok(CONSTRAINT_OPTIONS_RESPONSE),
		});
		show({ permissions: ["constraint:read"], requested: KITCHEN_ONLY });

		const limit = await screen.findByRole("listitem", {
			name: /Days in a row/,
		});
		await waitFor(() => {
			expect(limit).toHaveTextContent(
				"No full-timer goes more than 6 days in a row without a Day off or Rest day."
			);
		});
	});

	it("given_everyDepartment_when_listed_then_aRuleForFullTimersSaysSoFromTheFirstReadableDepartmentsTypes", async () => {
		const calls = stubApi({
			[COMPANY_CONSTRAINTS]: ok([companyRest, DAYS_LIMIT_FIXTURE]),
			[`GET ${KITCHEN}/constraint-options`]: ok(CONSTRAINT_OPTIONS_RESPONSE),
		});
		show({ held: { "d-1": ["constraint:read"] } });

		const limit = await screen.findByRole("listitem", {
			name: /Days in a row/,
		});
		await waitFor(() => {
			expect(limit).toHaveTextContent(
				"No full-timer goes more than 6 days in a row without a Day off or Rest day."
			);
		});
		expect(calls.map((call) => call.path)).toContain(
			`${KITCHEN}/constraint-options`
		);
	});

	it("given_everyDepartment_when_listed_then_offersNoMakeStricter", async () => {
		const user = userEvent.setup();
		stubApi({ [COMPANY_CONSTRAINTS]: ok([companyRest, kitchenCover]) });
		show({ permissions: ["constraint:read", "constraint:create"] });

		await showCompany(user);
		await screen.findByRole("listitem", { name: /Company rest/ });
		expect(screen.queryByRole("button", { name: /stricter here/ })).toBeNull();
	});

	it("given_constraintsOfSeveralPurposes_when_listed_then_oneSectionEachThenTheCompanysFolded", async () => {
		stubApi({
			[COMPANY_CONSTRAINTS]: ok([companyRest, kitchenCover, barSupervisor]),
		});
		show({ permissions: ["constraint:read"] });

		const staffing = await screen.findByRole("region", {
			name: "People on shifts · 2",
		});
		expect(
			within(staffing).getByRole("listitem", { name: /Morning cover/ })
		).toBeVisible();
		expect(
			within(staffing).getByRole("listitem", { name: /Closing supervisor/ })
		).toBeVisible();
		// On duty throughout holds no live kind (ADR-0128 in the API), so it has no section.
		expect(
			screen.queryByRole("region", { name: /^On duty throughout/ })
		).toBeNull();
		expect(
			screen.getByRole("region", { name: "Set by the company · 1" })
		).toBeVisible();
		expect(screen.queryByRole("tablist")).toBeNull();
	});

	// A rule asking for more people than hold the title is still used by generation (the roster comes out short),
	// so it is a warning that says so, not an error claiming no roster can use it.
	it("given_aRuleAskingThreeDutyManagersWithTwoHolders_when_listed_then_aWarningSaysItsShiftsWillBeShort", async () => {
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([dutyCover("3")]),
			...TWO_DUTY_MANAGERS,
		});
		show({
			permissions: ["constraint:read", "constraint:update", "job_title:read"],
			requested: KITCHEN_ONLY,
		});

		const row = await screen.findByRole("listitem", { name: /Duty cover/ });
		expect(
			await within(row).findByText(
				"It asks for 3, but only 2 people hold Duty Manager, so its shifts will be short until more people hold it or the number is lowered."
			)
		).toBeVisible();
		expect(within(row).queryByText("Needs attention")).toBeNull();
		expect(
			within(row).getByRole("button", { name: "Edit Duty cover" })
		).toBeVisible();
		const notes = screen.getAllByRole("note").map((note) => note.textContent);
		expect(notes).toContainEqual(
			expect.stringMatching(
				/^1 staffing rule asks for more people than hold its job titles\. Rosters still use it, but its shifts will be short/
			)
		);
		expect(notes).not.toContainEqual(
			expect.stringMatching(/needs attention|can’t use/)
		);
	});

	// The owner's case: he lowered the headcount to the two who hold the title; the live rule is what counts.
	it("given_theHeadcountEditedToTwo_when_listed_then_nothingIsFlaggedAndNoBanner", async () => {
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([dutyCover("2")]),
			...TWO_DUTY_MANAGERS,
		});
		show({
			permissions: ["constraint:read", "job_title:read"],
			requested: KITCHEN_ONLY,
		});

		const row = await screen.findByRole("listitem", { name: /Duty cover/ });
		await waitFor(() => {
			expect(jobTitleReads).toBeGreaterThan(0);
		});
		expect(within(row).queryByText("Needs attention")).toBeNull();
		expect(screen.queryByText(/needs? attention\./)).toBeNull();
	});

	it("given_aRenamedRule_when_listed_then_itIsStillFlaggedByItsOwnValues", async () => {
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([
				dutyCover("3", "AT_LEAST", "Day managers"),
			]),
			...TWO_DUTY_MANAGERS,
		});
		show({
			permissions: ["constraint:read", "job_title:read"],
			requested: KITCHEN_ONLY,
		});

		const row = await screen.findByRole("listitem", { name: /Day managers/ });
		expect(
			await within(row).findByText(/^It asks for 3, but only 2 people hold/)
		).toBeVisible();
	});

	it("given_atMostMoreThanHold_when_listed_then_neverFlagged", async () => {
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([dutyCover("5", "AT_MOST")]),
			...TWO_DUTY_MANAGERS,
		});
		show({
			permissions: ["constraint:read", "job_title:read"],
			requested: KITCHEN_ONLY,
		});

		const row = await screen.findByRole("listitem", { name: /Duty cover/ });
		await waitFor(() => {
			expect(jobTitleReads).toBeGreaterThan(0);
		});
		expect(within(row).queryByText("Needs attention")).toBeNull();
	});

	it("given_noJobTitleRead_when_listed_then_flagsNoRuleForCapacity", async () => {
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([dutyCover("3")]),
			...TWO_DUTY_MANAGERS,
		});
		show({ permissions: ["constraint:read"], requested: KITCHEN_ONLY });

		const row = await screen.findByRole("listitem", { name: /Duty cover/ });
		expect(within(row).queryByText("Needs attention")).toBeNull();
		expect(jobTitleReads).toBe(0);
	});

	it("given_aSection_when_itsAddIsPressed_then_theChooserOpens", async () => {
		const user = userEvent.setup();
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([kitchenCover]),
			[`GET ${KITCHEN}/constraint-options`]: ok(CONSTRAINT_OPTIONS_RESPONSE),
		});
		show({
			permissions: ["constraint:read", "constraint:create"],
			requested: KITCHEN_ONLY,
		});

		const staffing = await screen.findByRole("region", {
			name: /^People on shifts/,
		});
		await user.click(within(staffing).getByRole("button", { name: "Add" }));

		expect(
			await screen.findByRole("radio", { name: "People on a shift" })
		).toBeVisible();
	});

	it("given_aDepartmentFilter_when_adding_then_theDialogStartsInIt", async () => {
		const user = userEvent.setup();
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([kitchenCover]),
			[`GET ${KITCHEN}/constraint-options`]: ok(CONSTRAINT_OPTIONS_RESPONSE),
		});
		show({
			permissions: ["constraint:read", "constraint:create"],
			requested: KITCHEN_ONLY,
		});

		await user.click(
			await screen.findByRole("button", { name: "Add constraint" })
		);

		const dialog = await screen.findByRole("dialog", {
			name: "Add constraint",
		});
		expect(
			within(dialog).getByRole("button", { name: /^Department/ })
		).toHaveTextContent("Orchard › Kitchen");
	});

	it("given_theWorkPolicyReadKey_when_listed_then_linksToTheWorkPolicyInSettings", async () => {
		stubApi({ [COMPANY_CONSTRAINTS]: ok([kitchenCover]) });
		show({ permissions: ["constraint:read", "scheduling_policy:read"] });

		const link = await screen.findByRole("link", { name: "Open work policy" });
		expect(link).toHaveAttribute("href", "/settings?section=scheduling");
	});

	it("given_noWorkPolicyReadKey_when_listed_then_offersNoLinkToIt", async () => {
		stubApi({ [COMPANY_CONSTRAINTS]: ok([kitchenCover]) });
		show({ permissions: ["constraint:read"] });

		await screen.findByRole("listitem", { name: /Morning cover/ });
		expect(screen.queryByRole("link", { name: "Open work policy" })).toBeNull();
	});

	it("given_noCreateKey_when_listed_then_offersNoAdd", async () => {
		stubApi({ [COMPANY_CONSTRAINTS]: ok([kitchenCover]) });
		show({ permissions: ["constraint:read"] });

		await screen.findByRole("listitem", { name: /Morning cover/ });
		expect(screen.queryByRole("button", { name: "Add constraint" })).toBeNull();
	});

	it.each<[string, Array<string>, boolean, boolean]>([
		[
			"only the delete key",
			["constraint:read", "constraint:delete"],
			false,
			true,
		],
		[
			"only the update key",
			["constraint:read", "constraint:update"],
			true,
			false,
		],
	])(
		"given_%s_when_listed_then_offersOnlyItsButton",
		async (_case, permissions, edits, deletes) => {
			stubApi({ [`GET ${KITCHEN}/constraints`]: ok([kitchenCover]) });
			show({ permissions, requested: KITCHEN_ONLY });

			const row = await screen.findByRole("listitem", {
				name: /Morning cover/,
			});
			expect(
				within(row).queryByRole("button", { name: "Edit Morning cover" }) !==
					null
			).toBe(edits);
			expect(
				within(row).queryByRole("button", { name: "Delete Morning cover" }) !==
					null
			).toBe(deletes);
		}
	);

	it("given_schedulesReadable_when_editing_then_theNoteCountsTheDrafts", async () => {
		const user = userEvent.setup();
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([kitchenCover]),
			[`GET ${KITCHEN}/constraint-options`]: ok(CONSTRAINT_OPTIONS_RESPONSE),
			[`GET ${COMPANY}/schedules`]: ok({
				content: [
					scheduleFixture({
						includedConstraintIds: [kitchenCover.constraintId],
					}),
				],
				page: { hasNext: false },
			}),
		});
		show({
			permissions: ["constraint:read", "constraint:update", "schedule:read"],
			requested: KITCHEN_ONLY,
		});

		await user.click(
			await screen.findByRole("button", { name: "Edit Morning cover" })
		);

		expect(
			await screen.findByText(
				"Saving changes this constraint for Kitchen: new schedules and 1 draft that uses it. Generated and published schedules keep their own copy."
			)
		).toBeVisible();
		expect(
			screen.getByRole("dialog", { name: "Edit constraint" })
		).toHaveAccessibleDescription("Orchard › Kitchen");
	});

	it("given_schedulesNotReadable_when_editing_then_theNoteSaysAnyDrafts", async () => {
		const user = userEvent.setup();
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([kitchenCover]),
			[`GET ${KITCHEN}/constraint-options`]: ok(CONSTRAINT_OPTIONS_RESPONSE),
		});
		show({
			permissions: ["constraint:read", "constraint:update"],
			requested: KITCHEN_ONLY,
		});

		await user.click(
			await screen.findByRole("button", { name: "Edit Morning cover" })
		);

		expect(
			await screen.findByText(
				"Saving changes this constraint for Kitchen, new schedules and any drafts that use it. Generated and published schedules keep their own copy."
			)
		).toBeVisible();
	});

	it("given_draftsUsingIt_when_deleting_then_theConfirmationNamesThemAndNothingElse", async () => {
		const user = userEvent.setup();
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([kitchenCover]),
			[`GET ${COMPANY}/schedules`]: ok({
				content: [
					scheduleFixture({
						includedConstraintIds: [kitchenCover.constraintId],
					}),
				],
				page: { hasNext: false },
			}),
		});
		show({
			permissions: ["constraint:read", "constraint:delete", "schedule:read"],
			requested: KITCHEN_ONLY,
		});

		await user.click(
			await screen.findByRole("button", { name: "Delete Morning cover" })
		);

		const dialog = await screen.findByRole("dialog", {
			name: "Delete Morning cover?",
		});
		await waitFor(() => {
			expect(dialog).toHaveTextContent(
				"It's removed from Kitchen and from 1 draft that uses it. Generated and published schedules keep their copy."
			);
		});
		expect(dialog).not.toHaveTextContent("names this shift");
		expect(
			within(dialog).getByRole("button", { name: "Delete constraint" })
		).toBeEnabled();
	});

	it("given_aRefusedDelete_when_confirmed_then_keepsTheDialogOpenAndSaysWhy", async () => {
		const user = userEvent.setup();
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([kitchenCover]),
			[`DELETE ${KITCHEN}/constraints/${kitchenCover.constraintId}`]:
				problemReply(403, "ACCESS_DENIED"),
		});
		show({
			permissions: ["constraint:read", "constraint:delete"],
			requested: KITCHEN_ONLY,
		});

		await user.click(
			await screen.findByRole("button", { name: "Delete Morning cover" })
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Delete Morning cover?",
		});
		await user.click(
			within(dialog).getByRole("button", { name: "Delete constraint" })
		);

		expect(await within(dialog).findByRole("alert")).toBeVisible();
		expect(dialog).toBeVisible();
	});

	it.each<[string, Array<string>, StubReply, string]>([
		[
			"no read key",
			["schedule:read"],
			ok([]),
			"You don’t have permission to see this department’s constraints.",
		],
		[
			"a failed read",
			["constraint:read"],
			problemReply(400, "BAD_REQUEST"),
			"We couldn’t load constraints. Try again.",
		],
		[
			"no constraints",
			["constraint:read"],
			ok([]),
			"No department constraints yet. Start with a staffing constraint: how many people each shift needs.",
		],
	])(
		"given_%s_when_listed_then_saysSo",
		async (_case, permissions, reply, text) => {
			stubApi({ [COMPANY_CONSTRAINTS]: reply });
			show({ permissions });

			expect(await screen.findByText(text)).toBeVisible();
		}
	);

	it("given_aSearchMatchingNothing_when_typed_then_saysNoConstraintsMatch", async () => {
		const user = userEvent.setup();
		stubApi({ [COMPANY_CONSTRAINTS]: ok([companyRest, kitchenCover]) });
		show({ permissions: ["constraint:read"] });
		await screen.findByRole("listitem", { name: /Morning cover/ });

		await user.type(
			screen.getByRole("searchbox", { name: "Search constraints" }),
			"Overtime"
		);

		expect(screen.getByText("No constraints match your search.")).toBeVisible();
	});

	it("shows only the departments where constraint:read is held, and offers Add only where constraint:create is held", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			// What the API answers: company rows once, then rows only from the departments where constraint:read is held.
			[COMPANY_CONSTRAINTS]: ok([companyRest, kitchenCover, barSupervisor]),
			[`GET ${KITCHEN}/constraint-options`]: ok(CONSTRAINT_OPTIONS_RESPONSE),
		});
		show({
			held: {
				"d-1": ["constraint:read", "constraint:create"],
				"d-2": ["constraint:read"],
			},
		});

		expect(
			await screen.findByRole("listitem", { name: /Morning cover/ })
		).toHaveTextContent("Kitchen");
		expect(
			screen.getByRole("listitem", { name: /Closing supervisor/ })
		).toHaveTextContent("Bar");
		await showCompany(user);
		expect(
			screen.getAllByRole("listitem", { name: /Company rest/ })
		).toHaveLength(1);

		await user.click(screen.getByRole("button", { name: "Filters" }));
		await user.click(screen.getByRole("button", { name: /^Department/ }));
		expect(
			screen.getAllByRole("option").map((option) => option.textContent)
		).toEqual(["All departments", "Bar", "Kitchen"]);
		await user.keyboard("{Escape}");
		await user.keyboard("{Escape}");

		await user.click(screen.getByRole("button", { name: "Add constraint" }));
		const dialog = await screen.findByRole("dialog", {
			name: "Add constraint",
		});
		await user.click(
			within(dialog).getByRole("button", { name: /^Department/ })
		);
		expect(
			screen.getAllByRole("option").map((option) => option.textContent)
		).toEqual(["Orchard › Kitchen"]);

		expect(
			calls.filter(
				(call) => call.path.includes("d-3") || call.search.includes("d-3")
			)
		).toEqual([]);
	});
});

describe("ConstraintsTab: staffing order", () => {
	const [closing, opening, weekday] = STAFFING_MUST_FIXTURES;
	/** Weekday cover first, then Closing and Opening cover, as the API answers them: by name. */
	const RANKED = [
		{ ...closing!, staffingRank: 2 },
		{ ...opening!, staffingRank: 3 },
		{ ...weekday!, staffingRank: 1 },
	];
	const OPTIONS = {
		[`GET ${KITCHEN}/constraint-options`]: ok(CONSTRAINT_OPTIONS_RESPONSE),
	};
	/** The staffing section's rows, each as its place and name. */
	const staffingRows = (): Array<string> =>
		screen
			.getAllByRole("listitem", { name: / cover$/ })
			.map(
				(item) =>
					`${within(item).queryByTitle("Fill order")?.textContent ?? "-"} ${
						within(item).getByText(/ cover$/).textContent
					}`
			);

	it("given_aSavedOrder_when_listed_then_rowsFollowItWithTheirPlaces", async () => {
		stubApi({ [`GET ${KITCHEN}/constraints`]: ok(RANKED), ...OPTIONS });
		show({ permissions: ["constraint:read"], requested: KITCHEN_ONLY });

		await screen.findByRole("listitem", { name: "Weekday cover" });
		expect(staffingRows()).toEqual([
			"1 Weekday cover",
			"2 Closing cover",
			"3 Opening cover",
		]);
	});

	it("given_aSearchHidingTheFirst_when_listed_then_theNextKeepsItsPlace", async () => {
		const user = userEvent.setup();
		stubApi({ [`GET ${KITCHEN}/constraints`]: ok(RANKED), ...OPTIONS });
		show({ permissions: ["constraint:read"], requested: KITCHEN_ONLY });

		await screen.findByRole("listitem", { name: "Weekday cover" });
		await user.type(
			screen.getByRole("searchbox", { name: "Search constraints" }),
			"Closing"
		);

		await waitFor(() => {
			expect(staffingRows()).toEqual(["2 Closing cover"]);
		});
	});

	it("given_noOrderYet_when_oneIsSaved_then_theStaffingSectionShowsIt", async () => {
		const user = userEvent.setup();
		stubApi({
			[`GET ${KITCHEN}/constraints`]: [ok(STAFFING_MUST_FIXTURES), ok(RANKED)],
			[`PUT ${KITCHEN}/constraints/staffing-order`]: ok([]),
			...OPTIONS,
		});
		show({
			permissions: ["constraint:read", "constraint:update"],
			requested: KITCHEN_ONLY,
		});

		const setFillOrder = await screen.findByRole("button", {
			name: "Set fill order",
		});
		expect(
			screen.getByRole("region", { name: "People on shifts · 3" })
		).toContainElement(setFillOrder);
		expect(staffingRows()).toEqual([
			"- Closing cover",
			"- Opening cover",
			"- Weekday cover",
		]);
		await user.click(setFillOrder);
		await user.click(
			screen.getByRole("button", { name: "Move Weekday cover up" })
		);
		await user.click(
			screen.getByRole("button", { name: "Move Weekday cover up" })
		);
		await user.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).toBeNull();
		});
		expect(staffingRows()).toEqual([
			"1 Weekday cover",
			"2 Closing cover",
			"3 Opening cover",
		]);
	});
});

describe("ConstraintsTab: readiness", () => {
	const READINESS = `GET ${COMPANY}/scheduling-readiness`;
	const BAR_NOT_READY = readinessFixture({
		departmentId: "d-2",
		departmentName: "Bar",
		ready: false,
		missing: ["STAFFING_CONSTRAINT"],
	});

	it("given_everyDepartment_when_oneIsNotReady_then_namesItAndANameSetsTheFilter", async () => {
		const user = userEvent.setup();
		const onDepartmentChange = vi.fn();
		const calls = stubApi({
			[COMPANY_CONSTRAINTS]: ok([]),
			[READINESS]: ok([readinessFixture(), BAR_NOT_READY]),
		});
		show({
			permissions: ["constraint:read", "schedule:create"],
			onDepartmentChange,
		});

		const note = await screen.findByText(
			"1 department isn’t ready to schedule:"
		);
		expect(screen.queryByRole("button", { name: "Kitchen" })).toBeNull();
		await user.click(screen.getByRole("button", { name: "Bar" }));
		expect(onDepartmentChange).toHaveBeenCalledWith("d-2");
		expect(note).toBeVisible();
		expect(
			calls
				.filter((call) => call.path.endsWith("/scheduling-readiness"))
				.map((call) => call.search)
		).toEqual(["branchId=b-1"]);
	});

	it("given_oneDepartmentNotReady_when_listed_then_showsItsChecklist", async () => {
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([]),
			[READINESS]: ok([
				readinessFixture({
					ready: false,
					missing: ["SHIFT", "STAFFING_CONSTRAINT"],
				}),
			]),
		});
		show({
			permissions: ["constraint:read", "schedule:create"],
			requested: { branchId: "b-1", departmentId: "d-1" },
		});

		const note = (
			await screen.findByText("Kitchen isn’t ready to schedule yet")
		).closest("[role='note']");
		expect(note).not.toBeNull();
		expect(within(note as HTMLElement).getAllByRole("listitem")).toHaveLength(
			2
		);
	});

	it("given_theWizardWaitingAndAReadyDepartment_when_listed_then_offersToCreateTheSchedule", async () => {
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([]),
			[READINESS]: ok([readinessFixture()]),
		});
		show({
			permissions: ["constraint:read", "schedule:create"],
			requested: { branchId: "b-1", departmentId: "d-1" },
			returnTo: returnLinkOf({
				next: "create",
				department: "d-1",
				week: "2026-11-16",
			}),
		});

		expect(
			await screen.findByText("Kitchen is ready to schedule.")
		).toBeVisible();
		expect(
			screen.getByRole("link", { name: "Create schedule" })
		).toHaveAttribute("href", "/scheduling/new?department=d-1&week=2026-11-16");
	});

	it("given_noScheduleCreateKey_when_listed_then_showsNoCalloutAndAsksNothing", async () => {
		const calls = stubApi({ [COMPANY_CONSTRAINTS]: ok([]) });
		show({ permissions: ["constraint:read"] });

		await screen.findByText(
			"No department constraints yet. Start with a staffing constraint: how many people each shift needs."
		);
		expect(screen.queryByRole("note")).toBeNull();
		expect(
			calls.filter((call) => call.path.endsWith("/scheduling-readiness"))
		).toEqual([]);
	});

	it("given_aSectionHeading_when_clicked_then_itFoldsToItsGist_andCollapseAllFoldsEverySection", async () => {
		const user = userEvent.setup();
		stubApi({ [`GET ${KITCHEN}/constraints`]: ok([kitchenCover]) });
		show({ permissions: ["constraint:read"], requested: KITCHEN_ONLY });

		const heading = await screen.findByRole("button", {
			name: /^People on shifts/,
		});
		expect(heading).toHaveAttribute("aria-expanded", "true");
		await user.click(heading);
		expect(heading).toHaveAttribute("aria-expanded", "false");
		expect(
			screen.queryByRole("listitem", { name: /Morning cover/ })
		).toBeNull();
		expect(screen.getByText("1 constraint")).toBeVisible();

		await user.click(screen.getByRole("button", { name: "Expand all" }));
		expect(
			screen.getByRole("listitem", { name: /Morning cover/ })
		).toBeVisible();
		await user.click(screen.getByRole("button", { name: "Collapse all" }));
		expect(heading).toHaveAttribute("aria-expanded", "false");
		expect(
			screen.queryByRole("listitem", { name: /Morning cover/ })
		).toBeNull();
	});

	it("given_aShowingFilter_when_itLeavesOutARuleNeedingAttention_then_theBannerSaysSo", async () => {
		const user = userEvent.setup();
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([
				withShiftGone(dutyCover("2")),
				{ ...barSupervisor, departmentId: "d-1", requirement: "SHOULD" },
			]),
			...TWO_DUTY_MANAGERS,
		});
		show({
			permissions: ["constraint:read", "job_title:read"],
			requested: KITCHEN_ONLY,
		});

		const row = await screen.findByRole("listitem", { name: /Duty cover/ });
		expect(await within(row).findByText("Needs attention")).toBeVisible();
		await user.click(screen.getByRole("button", { name: /^Filters/ }));
		await user.click(screen.getByRole("button", { name: /^Showing/ }));
		await user.click(screen.getByRole("option", { name: "If possible" }));

		expect(screen.queryByRole("listitem", { name: /Duty cover/ })).toBeNull();
		expect(
			screen.getByText("1 more needs attention outside this filter.")
		).toBeVisible();
		expect(
			screen.getByRole("button", { name: "Remove Showing: If possible" })
		).toBeVisible();
	});

	it("given_theShowingFilter_when_opened_then_noEmptyOnDutyThroughoutGroup", async () => {
		const user = userEvent.setup();
		stubApi({
			[`GET ${KITCHEN}/constraints`]: ok([
				dutyCover("3"),
				{ ...barSupervisor, departmentId: "d-1" },
			]),
			[`GET ${KITCHEN}/constraint-options`]: ok(CONSTRAINT_OPTIONS_RESPONSE),
			...TWO_DUTY_MANAGERS,
		});
		show({
			permissions: ["constraint:read", "job_title:read"],
			requested: KITCHEN_ONLY,
		});

		await screen.findByRole("listitem", { name: /Duty cover/ });
		await user.click(screen.getByRole("button", { name: /^Filters/ }));
		await user.click(screen.getByRole("button", { name: /^Showing/ }));

		expect(
			screen.getByRole("group", { name: "People on shifts" })
		).toBeVisible();
		// On duty throughout holds no live kind (ADR-0128 in the API), so it is no group of the filter.
		expect(
			screen.queryByRole("group", { name: "On duty throughout" })
		).toBeNull();
	});
});
