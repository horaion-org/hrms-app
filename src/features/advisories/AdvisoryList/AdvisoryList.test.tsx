import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import type { Advisory } from "@/features/advisories/api";
import { AdvisoryList } from "@/features/advisories/AdvisoryList";
import { ADVISORIES_FIXTURE } from "@/features/advisories/fixtures";

const show = (advisories: ReadonlyArray<Advisory>): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<AdvisoryList advisories={advisories} />
		</I18nextProvider>
	);
};

describe("AdvisoryList", () => {
	it("groups the advisories by type, in order, each heading with its count", () => {
		show(ADVISORIES_FIXTURE.advisories);
		expect(
			screen.getAllByRole("heading").map((heading) => heading.textContent)
		).toEqual([
			"Discrepancies 1",
			"Upcoming changes 1",
			"For your awareness 1",
		]);
	});

	it("leaves out a type with no advisories", () => {
		show(ADVISORIES_FIXTURE.advisories.slice(0, 1));
		expect(
			screen.getAllByRole("heading").map((heading) => heading.textContent)
		).toEqual(["Discrepancies 1"]);
	});

	it("shows five of a long group, and the rest on Show all", async () => {
		const user = userEvent.setup();
		const discrepancy = ADVISORIES_FIXTURE.advisories[0]!;
		show(
			Array.from({ length: 6 }, (_, index) => ({
				...discrepancy,
				advisoryId: `adv-${index}`,
				message: `Finding ${index + 1}.`,
			}))
		);
		expect(screen.queryByText("Finding 6.")).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: /Show all/ }));

		expect(screen.getByText("Finding 6.")).toBeVisible();
	});
});
