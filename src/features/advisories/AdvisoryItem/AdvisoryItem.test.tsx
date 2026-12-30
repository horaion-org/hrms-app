import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { MemoryRouterHarness } from "@/components/utils/MemoryRouterHarness";
import { authTestI18n } from "@/features/auth/testingI18n";
import type { Advisory } from "@/features/advisories/api";
import { AdvisoryItem } from "@/features/advisories/AdvisoryItem";
import {
	DISCREPANCY_ADVISORY as DISCREPANCY,
	REST_BETWEEN_SHIFTS_RULE,
} from "@/features/advisories/fixtures";

/** Renders the discrepancy, changed as given, and waits for the router to render it. */
const show = async (changes: Partial<Advisory> = {}): Promise<void> => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<MemoryRouterHarness>
				<AdvisoryItem advisory={{ ...DISCREPANCY, ...changes }} />
				<p>Rendered</p>
			</MemoryRouterHarness>
		</I18nextProvider>
	);
	await screen.findByText("Rendered");
};

describe("AdvisoryItem", () => {
	it("shows the priority, the new mark, the date to act by, the headline and the figures", async () => {
		await show();
		expect(screen.getByText("High")).toBeVisible();
		expect(screen.getByText("New")).toBeVisible();
		expect(screen.getByText("Act by Jan 31, 2027")).toBeVisible();
		expect(screen.getByText(DISCREPANCY.headline!)).toBeVisible();
		expect(screen.getByText("Yours 8 hours · Law 11 hours")).toBeVisible();
	});

	it("calls the figure guidance when its source is not binding", async () => {
		await show({
			regulation: {
				...DISCREPANCY.regulation!,
				legalWeight: "OFFICIAL_GUIDELINE",
			},
		});
		expect(screen.getByText("Yours 8 hours · Guidance 11 hours")).toBeVisible();
	});

	it("tags a regulation that is only proposed", async () => {
		await show({
			regulation: { ...DISCREPANCY.regulation!, status: "PROPOSED" },
		});
		expect(screen.getByText("Proposed")).toBeVisible();
	});

	it("shows no tag for a regulation in force", async () => {
		await show();
		expect(
			screen.queryByText(/^(Announced|Proposed)$/)
		).not.toBeInTheDocument();
	});

	it("shows one figure alone when only the other is unknown", async () => {
		await show({ yours: null });
		expect(screen.getByText("Law 11 hours")).toBeVisible();
	});

	it("shows no figure line when neither figure is known", async () => {
		await show({ yours: null, law: null });
		expect(screen.queryByText(/^Yours|^Law/)).not.toBeInTheDocument();
	});

	it("shows an advisory saved before headlines as its message", async () => {
		await show({
			headline: null,
			message: "Your daily limit is above the law.",
		});
		expect(
			screen.getByText("Your daily limit is above the law.")
		).toBeVisible();
	});

	it("shows a chip per related rule, linking to the rule", async () => {
		await show();
		expect(
			screen.getByRole("link", { name: "Work policy · Rest between shifts" })
		).toHaveAttribute(
			"href",
			`/settings?section=scheduling&rule=${REST_BETWEEN_SHIFTS_RULE.ruleId}`
		);
		expect(screen.getByText("Differs")).toBeVisible();
	});

	it("says a finding is outside the company's rules when the product tracks no such rule", async () => {
		await show({ relatedRules: [], missingRuleType: "NOT_TRACKED" });
		expect(screen.getByText("Outside your rules")).toBeVisible();
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
	});

	it("says there is no rule for this yet and links to the work policy, where one is added", async () => {
		await show({ relatedRules: [], missingRuleType: "REST_BETWEEN_SHIFTS" });
		expect(screen.getByText(/No rule for this yet/)).toBeVisible();
		expect(
			screen.getByRole("link", { name: "Open Work policy" })
		).toHaveAttribute("href", "/settings?section=scheduling");
	});

	it("says nothing of rules when none is related and no type is named", async () => {
		await show({ relatedRules: [], missingRuleType: null });
		expect(screen.queryByText("Outside your rules")).not.toBeInTheDocument();
		expect(screen.queryByText(/No rule for this yet/)).not.toBeInTheDocument();
	});

	it.each([
		["MEDIUM", "Medium"],
		["LOW", "Low"],
	] as const)("words the %s priority", async (priority, label) => {
		await show({ priority });
		expect(screen.getByText(label)).toBeVisible();
	});

	it("shows no priority a newer API adds, no new mark for an old advisory and no date when there is none", async () => {
		await show({
			priority: "UNKNOWN",
			newSincePreviousRun: false,
			actBy: null,
		});
		expect(screen.queryByText("High")).not.toBeInTheDocument();
		expect(screen.queryByText("New")).not.toBeInTheDocument();
		expect(screen.queryByText(/Act by/)).not.toBeInTheDocument();
	});

	it("keeps the action and the source behind Details until it is opened", async () => {
		const user = userEvent.setup();
		await show();
		expect(screen.queryByText("Action")).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Details" }));

		expect(screen.getByText("Action")).toBeVisible();
		expect(
			screen.getByText(DISCREPANCY.suggestedAction!, { exact: false })
		).toBeVisible();
		expect(
			screen.getByRole("link", { name: "Open the source: Rest between shifts" })
		).toBeVisible();
	});

	it("offers no Details when there is neither an action nor a source", async () => {
		await show({ suggestedAction: null, regulation: null });
		expect(
			screen.queryByRole("button", { name: "Details" })
		).not.toBeInTheDocument();
	});

	it("shows markup in the headline and the figures as the characters it is", async () => {
		await show({
			headline: "<img src=x onerror=alert(1)> Limit differs",
			yours: "<b>14</b>",
		});
		expect(
			screen.getByText("<img src=x onerror=alert(1)> Limit differs")
		).toBeVisible();
		expect(screen.getByText("Yours <b>14</b> · Law 11 hours")).toBeVisible();
		expect(screen.queryByRole("img")).not.toBeInTheDocument();
	});
});
