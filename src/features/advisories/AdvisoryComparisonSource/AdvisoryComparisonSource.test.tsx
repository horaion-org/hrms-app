import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import {
	AdvisoryComparisonSource,
	type AdvisoryComparisonSourceProps,
} from "@/features/advisories/AdvisoryComparisonSource";

const CITATION = "Employment Act s 38(5)";
const PAGE = "https://sso.agc.gov.sg/Act/EmA1968?ProvIds=pr38-";

const show = (props: Partial<AdvisoryComparisonSourceProps> = {}): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<AdvisoryComparisonSource
				name="Overtime a month"
				sourceLabel={CITATION}
				sourceUrl={PAGE}
				{...props}
			/>
		</I18nextProvider>
	);
};

describe("AdvisoryComparisonSource", () => {
	it("links the citation to the law's page, in a new tab that cannot reach back into the app", () => {
		show();

		const link = screen.getByRole("link", {
			name: "Employment Act s 38(5): Overtime a month",
		});
		expect(link).toHaveTextContent(CITATION);
		expect(link).toHaveAttribute("href", PAGE);
		expect(link).toHaveAttribute("target", "_blank");
		expect(link).toHaveAttribute("rel", "noopener noreferrer");
	});

	it("reads Source when there is no citation", () => {
		show({ sourceLabel: null });

		expect(
			screen.getByRole("link", { name: "Source: Overtime a month" })
		).toHaveTextContent("Source");
	});

	it("shows the citation alone when there is no page", () => {
		show({ sourceUrl: null });

		expect(screen.getByText(CITATION)).toBeVisible();
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
	});

	it("shows nothing with neither", () => {
		show({ sourceLabel: null, sourceUrl: null });

		expect(screen.queryByText(/./)).not.toBeInTheDocument();
	});
});
