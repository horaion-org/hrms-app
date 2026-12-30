import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import type { Advisory } from "@/features/advisories/api";
import { AdvisoryComingUpList } from "@/features/advisories/AdvisoryComingUpList";
import { UPCOMING_ADVISORY as UPCOMING } from "@/features/advisories/fixtures";

const show = (advisories: ReadonlyArray<Advisory>): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<AdvisoryComingUpList advisories={advisories} />
		</I18nextProvider>
	);
};

describe("AdvisoryComingUpList", () => {
	it("shows the day it applies, the headline and the law's figure", () => {
		show([UPCOMING]);

		expect(screen.getByText("Jul 1, 2027")).toBeVisible();
		expect(screen.getByText(UPCOMING.headline!)).toBeVisible();
		expect(screen.getByText("$1.50 an hour")).toBeVisible();
	});

	it("prefers the date to act by over the regulation's own", () => {
		show([{ ...UPCOMING, actBy: "2027-01-01" }]);

		expect(screen.getByText("Jan 1, 2027")).toBeVisible();
	});

	it("shows no figure when the change has none", () => {
		show([{ ...UPCOMING, law: null }]);

		expect(screen.getByText(UPCOMING.headline!)).toBeVisible();
		expect(screen.queryByText("$1.50 an hour")).not.toBeInTheDocument();
	});

	it("shows no date when none is stated", () => {
		show([{ ...UPCOMING, actBy: null, regulation: null }]);

		expect(screen.getByText(UPCOMING.headline!)).toBeVisible();
		expect(screen.queryByText(/2027/)).not.toBeInTheDocument();
	});

	it("tags a change that is announced, and none already in force", () => {
		show([
			UPCOMING,
			{
				...UPCOMING,
				advisoryId: "in-force",
				regulation: { ...UPCOMING.regulation!, status: "IN_FORCE" },
			},
		]);

		expect(screen.getAllByText("Announced")).toHaveLength(1);
	});

	it("shows the action, the source and its quote behind Details", async () => {
		show([
			{
				...UPCOMING,
				suggestedAction: "Budget for the higher rate.",
				regulation: { ...UPCOMING.regulation!, quote: "Pay $1.50 an hour." },
			},
		]);
		expect(screen.queryByText("Action")).not.toBeInTheDocument();

		await userEvent
			.setup()
			.click(screen.getByRole("button", { name: "Details" }));

		expect(
			screen.getByText("Budget for the higher rate.", { exact: false })
		).toBeVisible();
		expect(
			screen.getByRole("link", { name: "Open the source: Overtime pay" })
		).toBeVisible();
		expect(screen.getByText("Pay $1.50 an hour.")).toBeVisible();
	});

	it("offers no Details with neither an action nor a source", () => {
		show([{ ...UPCOMING, regulation: null }]);

		expect(
			screen.queryByRole("button", { name: "Details" })
		).not.toBeInTheDocument();
	});

	it("shows markup in the headline as the characters it is", () => {
		show([{ ...UPCOMING, headline: "<img src=x onerror=alert(1)> Rate" }]);

		expect(screen.getByText("<img src=x onerror=alert(1)> Rate")).toBeVisible();
		expect(screen.queryByRole("img")).not.toBeInTheDocument();
	});
});
