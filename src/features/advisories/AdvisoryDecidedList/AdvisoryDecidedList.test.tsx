import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it, vi } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import {
	AdvisoryDecidedList,
	type Undo,
} from "@/features/advisories/AdvisoryDecidedList";
import {
	BREAK_COMPARISON,
	DISCREPANCY_ADVISORY as DISCREPANCY,
	LATER_DECISION,
} from "@/features/advisories/fixtures";

const show = async (undo?: Undo): Promise<void> => {
	const user = userEvent.setup();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<AdvisoryDecidedList
				comparisons={[{ ...BREAK_COMPARISON, decision: LATER_DECISION }]}
				undo={undo}
				advisories={[
					{
						...DISCREPANCY,
						decision: {
							...LATER_DECISION,
							decisionId: "dec-2",
							decision: "NOT_APPLICABLE",
							until: null,
						},
					},
				]}
			/>
		</I18nextProvider>
	);
	await user.click(screen.getByRole("button", { name: "2 decided" }));
};

describe("AdvisoryDecidedList", () => {
	it("shows each decided item with its decision once opened", async () => {
		await show();

		expect(screen.getByText("Breaks")).toBeVisible();
		expect(screen.getByText("Later, until Jan 16, 2027")).toBeVisible();
		expect(screen.getByText(DISCREPANCY.headline!)).toBeVisible();
		expect(screen.getByText("Not applicable to us")).toBeVisible();
		expect(
			screen.queryByRole("button", { name: /^Undo/ })
		).not.toBeInTheDocument();
	});

	it("undoes the decision it is named for", async () => {
		const onUndo = vi.fn();
		await show({ onUndo, pending: false });

		await userEvent.click(
			screen.getByRole("button", {
				name: "Undo the decision on Breaks",
			})
		);

		expect(onUndo).toHaveBeenCalledWith(LATER_DECISION.decisionId);
	});
});
