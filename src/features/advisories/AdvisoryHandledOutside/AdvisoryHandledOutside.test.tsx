import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import { advisorySectionsOf } from "@/features/advisories/advisoryScreen";
import { AdvisoryHandledOutside } from "@/features/advisories/AdvisoryHandledOutside";
import { ADVISORIES_FIXTURE } from "@/features/advisories/fixtures";

const OUTSIDE = advisorySectionsOf(ADVISORIES_FIXTURE).handledOutside;

describe("AdvisoryHandledOutside", () => {
	it("shows the count folded, and each headline once opened", async () => {
		const user = userEvent.setup();
		render(
			<I18nextProvider i18n={authTestI18n}>
				<AdvisoryHandledOutside advisories={OUTSIDE} />
			</I18nextProvider>
		);
		expect(
			screen.queryByText("Annual leave is not recorded")
		).not.toBeInTheDocument();

		await user.click(
			screen.getByRole("button", { name: "2 handled outside Horaion" })
		);

		expect(screen.getByText("Annual leave is not recorded")).toBeVisible();
		expect(screen.getByText("Childcare leave is not recorded")).toBeVisible();
	});
});
