import { render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouterHarness } from "@/components/utils/MemoryRouterHarness";
import { authTestI18n } from "@/features/auth/testingI18n";
import type { AdvisoryComparison } from "@/features/advisories/api";
import type { Decide } from "@/features/advisories/AdvisoryDecisionActions";
import { AdvisoryComparisonList } from "@/features/advisories/AdvisoryComparisonList";
import {
	BREAK_COMPARISON,
	DAILY_HOURS_COMPARISON,
	LONGEST_RUN_COMPARISON,
	MORNING_SHIFT_RULE,
	OVERTIME_COMPARISON,
	WORK_POLICY_RULE,
} from "@/features/advisories/fixtures";

/** Renders the comparisons and waits for the router to render them. */
const show = async (
	comparisons: ReadonlyArray<AdvisoryComparison>,
	decide?: Decide
): Promise<void> => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<MemoryRouterHarness>
				<AdvisoryComparisonList comparisons={comparisons} decide={decide} />
				<p>Rendered</p>
			</MemoryRouterHarness>
		</I18nextProvider>
	);
	await screen.findByText("Rendered");
};

const rowOf = (name: string): HTMLElement =>
	screen.getByText(name).closest("li")!;

describe("AdvisoryComparisonList", () => {
	it("names the columns once, and each figure for screen readers", async () => {
		await show([BREAK_COMPARISON, DAILY_HOURS_COMPARISON]);

		const onScreen = (text: string): Array<HTMLElement> =>
			screen
				.getAllByText(text)
				.filter((element) => !element.classList.contains("sr-only"));
		expect(onScreen("Yours")).toHaveLength(1);
		expect(onScreen("Law")).toHaveLength(1);
		expect(rowOf("Hours a day").querySelectorAll(".sr-only")).toHaveLength(2);
	});

	it("shows breaks that differ: where, how many shifts have none against the law, Differs and the fix for every shift", async () => {
		await show([BREAK_COMPARISON]);
		const row = rowOf("Breaks");

		expect(within(row).getByText("Shifts · Kitchen")).toBeVisible();
		expect(within(row).getByText("2 shifts, no break")).toBeVisible();
		expect(within(row).getByText("By 6 hours")).toBeVisible();
		expect(within(row).getByText("Differs")).toBeVisible();
		expect(
			within(row).getByRole("link", { name: "Fix 2 shifts" })
		).toHaveAttribute(
			"href",
			`/scheduling?view=shifts&branch=b-1&department=d-1&shift=${MORNING_SHIFT_RULE.ruleId}`
		);
	});

	it("shows a limit that differs with both figures and a single fix", async () => {
		await show([DAILY_HOURS_COMPARISON]);
		const row = rowOf("Hours a day");

		expect(within(row).getByText("Work policy")).toBeVisible();
		expect(within(row).getByText("14 hours")).toBeVisible();
		expect(within(row).getByText("At most 12 hours")).toBeVisible();
		expect(within(row).getByRole("link", { name: "Fix" })).toBeVisible();
	});

	it("shows a match as one line, both figures, that opens the rule, with the Matches mark under it", async () => {
		await show([OVERTIME_COMPARISON]);

		const line = screen.getByRole("link", {
			name: "Overtime a month: 72 hours, matches the law: At most 72 hours. Open the rule.",
		});
		expect(line).toHaveAttribute(
			"href",
			`/settings?section=scheduling&rule=${OVERTIME_COMPARISON.rules[0]!.ruleId}`
		);
		expect(within(line).getByText("72 hours")).toBeVisible();
		expect(within(line).getByText("At most 72 hours")).toBeVisible();
		expect(within(line).queryByText("Matches")).not.toBeInTheDocument();
		expect(
			within(rowOf("Overtime a month")).getByText("Matches")
		).toBeVisible();
		expect(screen.queryByText("Work policy")).not.toBeInTheDocument();
	});

	it("shows a match whose rule no longer exists without a link", async () => {
		await show([
			{
				...OVERTIME_COMPARISON,
				rules: [{ ...WORK_POLICY_RULE, name: null }],
			},
		]);

		expect(screen.getByText("Overtime a month")).toBeVisible();
		expect(
			screen.queryByRole("link", { name: /Open the rule/ })
		).not.toBeInTheDocument();
	});

	it("shows a rule the company has not set as one line, Not set and the law's figure, that opens the work policy", async () => {
		await show([LONGEST_RUN_COMPARISON]);

		const line = screen.getByRole("link", {
			name: "Days without a rest day: not set. Law: At most 12 days. Open Work policy.",
		});
		expect(line).toHaveAttribute("href", "/settings?section=scheduling");
		expect(within(line).getByText("Not set")).toBeVisible();
		expect(within(line).getByText("At most 12 days")).toBeVisible();
		expect(screen.queryByText("None")).not.toBeInTheDocument();
	});

	it("folds the shifts under breaks that differ, and under nothing else", async () => {
		await show([BREAK_COMPARISON, DAILY_HOURS_COMPARISON, OVERTIME_COMPARISON]);

		expect(screen.getAllByRole("button", { name: "Shifts" })).toHaveLength(1);
		expect(
			within(rowOf("Breaks")).getByRole("button", { name: "Shifts" })
		).toBeVisible();
	});

	it("links every rule to the law's source, outside the line that opens the rule", async () => {
		await show([BREAK_COMPARISON, OVERTIME_COMPARISON, LONGEST_RUN_COMPARISON]);

		for (const name of [
			"MOM: hours of work: Breaks",
			"Employment Act s 38(5): Overtime a month",
			"Source: Days without a rest day",
		]) {
			const source = screen.getByRole("link", { name });
			expect(source).toHaveAttribute("href", BREAK_COMPARISON.sourceUrl);
			expect(source.parentElement?.closest("a")).toBeNull();
		}
	});

	it("offers a decision menu only on a rule that differs, and only to people who may decide", async () => {
		const decide: Decide = { onDecide: vi.fn(), pending: false };
		await show([BREAK_COMPARISON, OVERTIME_COMPARISON], decide);

		expect(
			screen.getByRole("button", { name: "Decide on Breaks" })
		).toBeVisible();
		expect(
			screen.queryByRole("button", { name: "Decide on Overtime a month" })
		).not.toBeInTheDocument();
	});

	it("offers no decision without the permission", async () => {
		await show([BREAK_COMPARISON]);

		expect(
			screen.queryByRole("button", { name: /^Decide on/ })
		).not.toBeInTheDocument();
	});
});
