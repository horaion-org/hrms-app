import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it, vi } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import {
	AdvisoryDecisionActions,
	type Decide,
} from "@/features/advisories/AdvisoryDecisionActions";

const MENU = "Decide on Break during a shift";

const show = (decide: Decide): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<AdvisoryDecisionActions
				decide={decide}
				name="Break during a shift"
				subjectKey="COMPARISON:BREAK_DURING_A_SHIFT"
			/>
		</I18nextProvider>
	);
};

describe("AdvisoryDecisionActions", () => {
	it("keeps both decisions in a menu named for its item", () => {
		show({ onDecide: vi.fn(), pending: false });

		expect(screen.getByRole("button", { name: MENU })).toBeVisible();
		expect(
			screen.queryByRole("menuitem", { name: "Later" })
		).not.toBeInTheDocument();
	});

	it.each([
		["Not applicable to us", "NOT_APPLICABLE"],
		["Later", "LATER"],
	] as const)("sends %s for its item", async (label, decision) => {
		const user = userEvent.setup();
		const onDecide = vi.fn();
		show({ onDecide, pending: false });

		await user.click(screen.getByRole("button", { name: MENU }));
		await user.click(await screen.findByRole("menuitem", { name: label }));

		expect(onDecide).toHaveBeenCalledWith(
			"COMPARISON:BREAK_DURING_A_SHIFT",
			decision
		);
	});

	it("waits while a decision is on its way", () => {
		show({ onDecide: vi.fn(), pending: true });

		expect(screen.getByRole("button", { name: MENU })).toBeDisabled();
	});
});
