import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import {
	AdvisoryDetails,
	type AdvisoryDetailsProps,
} from "@/features/advisories/AdvisoryDetails";
import { DISCREPANCY_ADVISORY } from "@/features/advisories/fixtures";
import { authTestI18n } from "@/features/auth/testingI18n";

const show = (
	changes: Partial<AdvisoryDetailsProps["advisory"]> = {}
): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<AdvisoryDetails advisory={{ ...DISCREPANCY_ADVISORY, ...changes }} />
		</I18nextProvider>
	);
};

const open = (): Promise<void> =>
	userEvent.setup().click(screen.getByRole("button", { name: "Details" }));

describe("AdvisoryDetails", () => {
	it("keeps the action, the source and the quote folded until opened", async () => {
		show();
		expect(screen.queryByText("Action")).not.toBeInTheDocument();

		await open();

		expect(
			screen.getByText(DISCREPANCY_ADVISORY.suggestedAction!, { exact: false })
		).toBeVisible();
		expect(
			screen.getByRole("link", { name: "Open the source: Rest between shifts" })
		).toBeVisible();
		expect(
			screen.getByText(DISCREPANCY_ADVISORY.regulation!.quote!)
		).toBeVisible();
	});

	it("shows the source alone when no action is suggested", async () => {
		show({ suggestedAction: null });

		await open();

		expect(screen.getByText("Source")).toBeVisible();
		expect(screen.queryByText("Action")).not.toBeInTheDocument();
	});

	it("offers no fold with neither", () => {
		show({ suggestedAction: null, regulation: null });

		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});
});
