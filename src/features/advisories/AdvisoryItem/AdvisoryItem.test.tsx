import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import type { Advisory } from "@/features/advisories/api";
import { AdvisoryItem } from "@/features/advisories/AdvisoryItem";
import { ADVISORIES_FIXTURE } from "@/features/advisories/fixtures";

const DISCREPANCY = ADVISORIES_FIXTURE.advisories[0]!;

const show = (changes: Partial<Advisory> = {}): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<AdvisoryItem advisory={{ ...DISCREPANCY, ...changes }} />
		</I18nextProvider>
	);
};

describe("AdvisoryItem", () => {
	it("shows the priority, the new mark, the date to act by and the message", () => {
		show();
		expect(screen.getByText("High")).toBeVisible();
		expect(screen.getByText("New")).toBeVisible();
		expect(screen.getByText("Act by Jan 31, 2027")).toBeVisible();
		expect(screen.getByText(DISCREPANCY.message)).toBeVisible();
	});

	it.each([
		["MEDIUM", "Medium"],
		["LOW", "Low"],
	] as const)("words the %s priority", (priority, label) => {
		show({ priority });
		expect(screen.getByText(label)).toBeVisible();
	});

	it("shows no priority a newer API adds, no new mark for an old advisory and no date when there is none", () => {
		show({ priority: "UNKNOWN", newSincePreviousRun: false, actBy: null });
		expect(screen.queryByText("High")).not.toBeInTheDocument();
		expect(screen.queryByText("New")).not.toBeInTheDocument();
		expect(screen.queryByText(/Act by/)).not.toBeInTheDocument();
	});

	it("keeps the action and the source behind Details until it is opened", async () => {
		const user = userEvent.setup();
		show();
		expect(screen.queryByText("Action")).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Details" }));

		expect(screen.getByText("Action")).toBeVisible();
		expect(
			screen.getByText(DISCREPANCY.suggestedAction!, { exact: false })
		).toBeVisible();
		expect(
			screen.getByRole("link", { name: "Open the source: Maximum daily hours" })
		).toBeVisible();
	});

	it("offers no Details when there is neither an action nor a source", () => {
		show({ suggestedAction: null, regulation: null });
		expect(
			screen.queryByRole("button", { name: "Details" })
		).not.toBeInTheDocument();
	});

	it("shows markup in the message as the characters it is", () => {
		show({ message: "<img src=x onerror=alert(1)> Limit differs" });
		expect(
			screen.getByText("<img src=x onerror=alert(1)> Limit differs")
		).toBeVisible();
		expect(screen.queryByRole("img")).not.toBeInTheDocument();
	});
});
