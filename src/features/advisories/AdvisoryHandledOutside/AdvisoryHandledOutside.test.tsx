import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import { advisorySectionsOf } from "@/features/advisories/advisoryScreen";
import type { Advisory } from "@/features/advisories/api";
import { AdvisoryHandledOutside } from "@/features/advisories/AdvisoryHandledOutside";
import {
	ADVISORIES_FIXTURE,
	DISCREPANCY_ADVISORY,
} from "@/features/advisories/fixtures";

/** Two findings with neither an action nor a source. */
const OUTSIDE = advisorySectionsOf(ADVISORIES_FIXTURE).handledOutside;

const show = (advisories: ReadonlyArray<Advisory>): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<AdvisoryHandledOutside advisories={advisories} />
		</I18nextProvider>
	);
};

describe("AdvisoryHandledOutside", () => {
	it("shows the count folded, and each headline once opened", async () => {
		const user = userEvent.setup();
		show(OUTSIDE);
		expect(
			screen.queryByText("Annual leave is not recorded")
		).not.toBeInTheDocument();

		await user.click(
			screen.getByRole("button", { name: "2 handled outside Horaion" })
		);

		expect(screen.getByText("Annual leave is not recorded")).toBeVisible();
		expect(screen.getByText("Childcare leave is not recorded")).toBeVisible();
		expect(
			screen.queryByRole("button", { name: "Details" })
		).not.toBeInTheDocument();
	});

	it("shows a finding's source behind its own Details once opened", async () => {
		const user = userEvent.setup();
		show([DISCREPANCY_ADVISORY, ...OUTSIDE]);

		await user.click(
			screen.getByRole("button", { name: "3 handled outside Horaion" })
		);
		await user.click(screen.getByRole("button", { name: "Details" }));

		expect(
			screen.getByRole("link", { name: "Open the source: Rest between shifts" })
		).toBeVisible();
	});
});
