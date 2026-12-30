import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it, vi } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import { STAFFING_MUST_FIXTURES } from "@/features/scheduling/constraints/fixtures";
import {
	StaffingOrderDialog,
	type StaffingOrderDialogProps,
} from "@/features/scheduling/constraints/StaffingOrderDialog";

const closing = STAFFING_MUST_FIXTURES[0]!;
const opening = STAFFING_MUST_FIXTURES[1]!;
const weekday = STAFFING_MUST_FIXTURES[2]!;

const dialogOf = (props: Partial<StaffingOrderDialogProps>): ReactElement => (
	<I18nextProvider i18n={authTestI18n}>
		<StaffingOrderDialog
			rules={STAFFING_MUST_FIXTURES}
			onClose={vi.fn()}
			onSave={vi.fn()}
			{...props}
		/>
	</I18nextProvider>
);

/** What each list item reads: its place, its name and any tag. */
const listed = (): Array<string | null> =>
	screen.getAllByRole("listitem").map((item) => item.textContent);

const button = (name: string): HTMLElement =>
	screen.getByRole("button", { name });

describe("StaffingOrderDialog", () => {
	it("given_noOrderSaved_when_opened_then_listsTheRulesNumberedAndSaysNoOrderIsSet", () => {
		render(dialogOf({}));

		expect(
			screen.getByRole("dialog", { name: "Set fill order" })
		).toHaveAccessibleDescription("No order set yet.");
		expect(listed()).toEqual([
			"1Closing coverInactive",
			"2Opening cover",
			"3Weekday cover",
		]);
	});

	it("given_aSavedOrder_when_opened_then_doesNotSayNoneIsSet", () => {
		render(
			dialogOf({
				rules: [
					{ ...weekday, staffingRank: 1 },
					{ ...opening, staffingRank: 2 },
				],
			})
		);

		expect(listed()).toEqual(["1Weekday cover", "2Opening cover"]);
		expect(screen.queryByText("No order set yet.")).toBeNull();
	});

	it("given_aRuleMovedDown_when_saved_then_sendsEveryIdInTheNewOrder", async () => {
		const user = userEvent.setup();
		const onSave = vi.fn();
		render(dialogOf({ onSave }));

		await user.click(button("Move Closing cover down"));
		await user.click(button("Save"));

		expect(onSave).toHaveBeenCalledWith([
			"opening-cover",
			"closing-cover",
			"weekday-cover",
		]);
	});

	it("given_theFirstRule_when_itsUpArrowIsPressed_then_nothingMoves", async () => {
		const user = userEvent.setup();
		render(dialogOf({}));
		const before = listed();

		expect(button("Move Closing cover up")).toHaveAttribute(
			"aria-disabled",
			"true"
		);
		await user.click(button("Move Closing cover up"));

		expect(listed()).toEqual(before);
	});

	it("given_theKeyboard_when_aRuleMoves_then_focusFollowsItAndTheMoveIsAnnounced", async () => {
		const user = userEvent.setup();
		render(dialogOf({}));

		button("Move Weekday cover up").focus();
		await user.keyboard("{Enter}");
		expect(button("Move Weekday cover up")).toHaveFocus();
		expect(
			screen.getByText("Weekday cover moved to place 2.")
		).toBeInTheDocument();

		await user.keyboard("{Enter}");
		// Now first: its up arrow has nowhere to go, so focus is on its down arrow.
		expect(button("Move Weekday cover down")).toHaveFocus();
	});

	it("given_aRefusedSave_when_shown_then_saysWhy", () => {
		render(dialogOf({ error: "The list changed. Check it and save again." }));

		expect(screen.getByRole("alert")).toHaveTextContent(
			"The list changed. Check it and save again."
		);
	});

	it("given_theRulesChangeWhileOpen_when_reloaded_then_theMovesStayAndTheNewRuleIsLast", async () => {
		const user = userEvent.setup();
		const { rerender } = render(dialogOf({ rules: [closing, weekday] }));

		await user.click(button("Move Weekday cover up"));
		rerender(dialogOf({ rules: [closing, opening, weekday] }));

		expect(listed()).toEqual([
			"1Weekday cover",
			"2Closing coverInactive",
			"3Opening cover",
		]);
	});

	it("given_aSaveUnderWay_when_shown_then_nothingMovesAndItCannotBeClosed", async () => {
		const user = userEvent.setup();
		render(dialogOf({ submitting: true }));
		const before = listed();

		await user.click(button("Move Closing cover down"));

		expect(listed()).toEqual(before);
		expect(button("Cancel")).toBeDisabled();
	});
});
