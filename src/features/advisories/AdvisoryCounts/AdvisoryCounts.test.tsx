import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import { AdvisoryCounts } from "@/features/advisories/AdvisoryCounts";

describe("AdvisoryCounts", () => {
	it("shows each number under its label", () => {
		render(
			<I18nextProvider i18n={authTestI18n}>
				<AdvisoryCounts counts={{ toFix: 3, comingUp: 1, matches: 4 }} />
			</I18nextProvider>
		);

		expect(screen.getByRole("region", { name: "To fix" })).toHaveTextContent(
			"3"
		);
		expect(screen.getByRole("region", { name: "Coming up" })).toHaveTextContent(
			"1"
		);
		expect(screen.getByRole("region", { name: "Matches" })).toHaveTextContent(
			"4"
		);
	});
});
