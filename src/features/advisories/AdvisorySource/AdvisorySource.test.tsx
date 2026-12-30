import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import type { AdvisoryRegulation } from "@/features/advisories/api";
import { AdvisorySource } from "@/features/advisories/AdvisorySource";

const HOURS: AdvisoryRegulation = {
	title: "Maximum daily hours",
	sourcePublisher: "Ministry of Manpower",
	sourceUrl: "https://www.mom.gov.sg/employment-practices/hours-of-work",
	quote: "An employee shall not work more than 12 hours in any one day.",
	effectiveFrom: null,
	legalWeight: "LAW",
	status: "IN_FORCE",
};

const show = (regulation: AdvisoryRegulation): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<AdvisorySource regulation={regulation} />
		</I18nextProvider>
	);
};

describe("AdvisorySource", () => {
	it("names the regulation and its publisher, and quotes it", () => {
		show(HOURS);
		expect(
			screen.getByText("Maximum daily hours · Ministry of Manpower", {
				exact: false,
			})
		).toBeVisible();
		expect(screen.getByText("Quoted")).toBeVisible();
		expect(
			screen.getByText(
				"An employee shall not work more than 12 hours in any one day."
			)
		).toBeVisible();
	});

	it("opens the source in a new tab that cannot reach back into the app", () => {
		show(HOURS);
		const link = screen.getByRole("link", {
			name: "Open the source: Maximum daily hours",
		});
		expect(link).toHaveAttribute("href", HOURS.sourceUrl);
		expect(link).toHaveAttribute("target", "_blank");
		expect(link).toHaveAttribute("rel", "noopener noreferrer");
	});

	it("shows no link when the source has none, and no quote when there is none", () => {
		show({ ...HOURS, sourceUrl: null, quote: null });
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
		expect(screen.queryByText("Quoted")).not.toBeInTheDocument();
	});

	it("shows markup in the quote as the characters it is", () => {
		show({ ...HOURS, quote: "<b>Twelve</b> hours" });
		expect(screen.getByText("<b>Twelve</b> hours")).toBeVisible();
	});
});
