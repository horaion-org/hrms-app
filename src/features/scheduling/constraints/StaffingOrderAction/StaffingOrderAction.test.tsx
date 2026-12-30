import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import {
	effectiveWorkspace,
	TEST_BRANCHES,
} from "@/common/testing/effectiveWorkspace";
import { envelope, problemReply, stubApi } from "@/common/testing/stubApi";
import { authTestI18n } from "@/features/auth/testingI18n";
import { storyCompany } from "@/features/people/storyCompany";
import type { DepartmentConstraint } from "@/features/scheduling/constraints/api";
import {
	CONSTRAINT_TYPE_OPTIONS,
	STAFFING_MUST_FIXTURES,
} from "@/features/scheduling/constraints/fixtures";
import { StaffingOrderAction } from "@/features/scheduling/constraints/StaffingOrderAction";
import { SCHEDULING_UNIT_RULES } from "@/features/scheduling/schedules/schedulesUnitRules";
import {
	resolveWorkspaceUnits,
	type UnitSelection,
} from "@/features/workspace/unitSelection";

const STAFFING_ORDER =
	"PUT /api/v1/companies/c-1/branches/b-1/departments/d-1/constraints/staffing-order";
/** Orchard's Kitchen (d-1), chosen in the Filters. */
const KITCHEN: UnitSelection = { branchId: "b-1", departmentId: "d-1" };
/** Orchard with Kitchen alone, so no Department filter is offered. */
const ONLY_KITCHEN = [
	{
		...TEST_BRANCHES[0]!,
		departments: [TEST_BRANCHES[0]!.departments[0]!],
	},
];
const CHOOSE_DEPARTMENT = "Choose a department to set fill order";
/** The test branches with `constraint:update` held at one department alone. */
const updateOnlyAt = (departmentId: string): typeof TEST_BRANCHES =>
	TEST_BRANCHES.map((branch) => ({
		...branch,
		departments: branch.departments.map((department) => ({
			...department,
			permissions:
				department.uuid === departmentId ? ["constraint:update"] : [],
		})),
	}));

beforeEach(() => {
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
	// The router scrolls to the top on load, which jsdom does not implement.
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
	resetApiClient();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

/** Renders the action after a heading, so a test can tell "nothing shown" from "not rendered yet". */
const show = ({
	permissions = ["constraint:read", "constraint:update"],
	branches = TEST_BRANCHES,
	requested = {},
	constraints = STAFFING_MUST_FIXTURES,
}: {
	permissions?: Array<string>;
	branches?: typeof TEST_BRANCHES;
	requested?: UnitSelection;
	constraints?: Array<DepartmentConstraint>;
}): void => {
	const units = resolveWorkspaceUnits(
		effectiveWorkspace({
			companies: [{ uuid: "c-1", name: "c-1", permissions, branches }],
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
		<>
			<h3>People on shifts</h3>
			<StaffingOrderAction
				companyId="c-1"
				constraints={constraints}
				types={CONSTRAINT_TYPE_OPTIONS}
				units={units}
			/>
		</>
	);
	render(
		<I18nextProvider i18n={authTestI18n}>
			<QueryClientProvider client={client}>
				{storyCompany(
					client,
					"c-1",
					branches
				)(Story, {
					parameters: { permissions },
				} as never)}
			</QueryClientProvider>
		</I18nextProvider>
	);
};

describe("StaffingOrderAction", () => {
	it.each<[string, Parameters<typeof show>[0]]>([
		[
			"oneRuleOnly",
			{
				requested: KITCHEN,
				constraints: STAFFING_MUST_FIXTURES.slice(0, 1),
			},
		],
		["noUpdateKey", { requested: KITCHEN, permissions: ["constraint:read"] }],
	])("given_%s_when_rendered_then_offersNoOrder", async (_case, setting) => {
		show(setting);

		await screen.findByRole("heading", { name: "People on shifts" });
		expect(screen.queryByRole("button", { name: "Set fill order" })).toBeNull();
	});

	it("given_severalDepartmentsAndNoneChosen_when_oneToOrderMayBeUpdated_then_asksToChooseADepartment", async () => {
		show({ permissions: ["constraint:read"], branches: updateOnlyAt("d-1") });

		expect(await screen.findByText(CHOOSE_DEPARTMENT)).toBeVisible();
		expect(screen.queryByRole("button", { name: "Set fill order" })).toBeNull();
	});

	it.each<[string, Parameters<typeof show>[0]]>([
		["noUpdateKey", { permissions: ["constraint:read"] }],
		[
			"theUpdateKeyOnlyWhereThereIsNoOrder",
			{ permissions: ["constraint:read"], branches: updateOnlyAt("d-2") },
		],
		[
			"noDepartmentWithTwoRules",
			{ constraints: STAFFING_MUST_FIXTURES.slice(0, 1) },
		],
	])(
		"given_noneChosenAnd_%s_when_rendered_then_showsNoHint",
		async (_case, setting) => {
			show(setting);

			await screen.findByRole("heading", { name: "People on shifts" });
			expect(screen.queryByText(CHOOSE_DEPARTMENT)).toBeNull();
		}
	);

	it("given_oneDepartmentChosen_when_rendered_then_offersItsOrderAndNoHint", async () => {
		show({ requested: KITCHEN });

		expect(
			await screen.findByRole("button", { name: "Set fill order" })
		).toBeVisible();
		expect(screen.queryByText(CHOOSE_DEPARTMENT)).toBeNull();
	});

	it("given_theOnlyDepartmentInReach_when_noneIsChosen_then_offersItsOrder", async () => {
		show({ branches: ONLY_KITCHEN });

		expect(
			await screen.findByRole("button", { name: "Set fill order" })
		).toBeVisible();
	});

	it("given_aRuleMoved_when_saved_then_sendsTheDepartmentsOrderAndCloses", async () => {
		const user = userEvent.setup();
		const calls = stubApi({
			[STAFFING_ORDER]: { status: 200, body: envelope([]) },
		});
		show({ requested: KITCHEN });

		await user.click(
			await screen.findByRole("button", { name: "Set fill order" })
		);
		await user.click(
			screen.getByRole("button", { name: "Move Weekday cover up" })
		);
		await user.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).toBeNull();
		});
		expect(calls.find((call) => call.method === "PUT")?.body).toEqual({
			constraintIds: ["closing-cover", "weekday-cover", "opening-cover"],
		});
	});

	it("given_theRulesChangedUnderneath_when_saved_then_theDialogStaysAndSaysSo", async () => {
		const user = userEvent.setup();
		stubApi({ [STAFFING_ORDER]: problemReply(400, "INVALID_STAFFING_ORDER") });
		show({ requested: KITCHEN });

		await user.click(
			await screen.findByRole("button", { name: "Set fill order" })
		);
		await user.click(screen.getByRole("button", { name: "Save" }));

		expect(
			await within(screen.getByRole("dialog")).findByRole("alert")
		).toHaveTextContent("The list changed. Check it and save again.");
	});
});
