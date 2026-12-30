import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { MemoryRouterHarness } from "@/components/utils/MemoryRouterHarness";
import { AdvisoryAffectedShifts } from "@/features/advisories/AdvisoryAffectedShifts";
import type { AdvisoryComparison } from "@/features/advisories/api";
import {
	BREAK_COMPARISON,
	DAILY_HOURS_COMPARISON,
	MANY_BREAKS_COMPARISON,
	MORNING_SHIFT_RULE,
} from "@/features/advisories/fixtures";
import { authTestI18n } from "@/features/auth/testingI18n";

/** Renders the comparison's shifts and waits for the router to render them. */
const show = async (comparison: AdvisoryComparison): Promise<void> => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<MemoryRouterHarness>
				<AdvisoryAffectedShifts comparison={comparison} />
				<p>Rendered</p>
			</MemoryRouterHarness>
		</I18nextProvider>
	);
	await screen.findByText("Rendered");
};

const open = (): Promise<void> =>
	userEvent.setup().click(screen.getByRole("button", { name: "Shifts" }));

describe("AdvisoryAffectedShifts", () => {
	it("keeps the shifts folded until opened, then links each to its own screen", async () => {
		await show(BREAK_COMPARISON);
		expect(screen.queryByRole("link")).not.toBeInTheDocument();

		await open();

		expect(screen.getAllByRole("link")).toHaveLength(2);
		expect(
			screen.getByRole("link", { name: "Morning · 8 hours" })
		).toHaveAttribute(
			"href",
			`/scheduling?view=shifts&branch=b-1&department=d-1&shift=${MORNING_SHIFT_RULE.ruleId}`
		);
		expect(screen.queryByText(/more$/)).not.toBeInTheDocument();
	});

	it("counts the shifts the API does not list", async () => {
		await show(MANY_BREAKS_COMPARISON);

		await open();

		expect(screen.getAllByRole("link")).toHaveLength(50);
		expect(screen.getByText("13 more")).toBeVisible();
	});

	it("names a shift that no longer exists without a link", async () => {
		await show({
			...BREAK_COMPARISON,
			rules: [{ ...MORNING_SHIFT_RULE, name: null }],
		});

		await open();

		expect(screen.getByText("Rule no longer exists")).toBeVisible();
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
	});

	it("offers no fold for a comparison about another rule", async () => {
		await show(DAILY_HOURS_COMPARISON);

		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});
});
