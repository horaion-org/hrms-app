import { composeStories } from "@storybook/react-vite";
import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import * as stories from "./LeaveHeadcountLimitDays.stories";

const { Over, TwoLimits, NoLeaveAllowed, EveryDayFits } =
	composeStories(stories);

it("given_twoDaysOver_when_shown_then_saysHowManyAndCountsEachDayIfApproved", () => {
	render(<Over />);

	expect(screen.getByRole("note")).toHaveTextContent(
		/^Over the limit on 2 of 3 daysBell Attendant: at most 2 on leave on the same day\.$/
	);
	const table = screen.getByRole("table", { name: "Days against the limit" });
	expect(
		within(table)
			.getAllByRole("columnheader")
			.map((header) => header.textContent)
	).toEqual(["Day", "If approved"]);
	const rows = within(table).getAllByRole("row").slice(1);
	expect(
		rows.map((row) =>
			within(row)
				.getAllByRole("cell")
				.slice(1)
				.map((cell) => cell.textContent)
		)
	).toEqual([["2 of 2 · fits"], ["3 of 2 · over"], ["3 of 2 · over"]]);
	expect(rows[0]).toHaveTextContent(/12/);
});

it("given_twoLimitsGoneOver_when_shown_then_namesBothOnce", () => {
	render(<TwoLimits />);

	const warning = screen.getByRole("note");
	expect(warning).toHaveTextContent(
		"Bell Attendant: at most 2 on leave on the same day."
	);
	expect(warning).toHaveTextContent(
		"At most 6 people on leave on the same day."
	);
});

it("given_noLeaveAllowed_when_shown_then_countsAgainstZero", () => {
	render(<NoLeaveAllowed />);

	expect(screen.getByText("5 of 0 · over")).toBeVisible();
});

it("given_everyDayFits_when_shown_then_showsNothing", () => {
	render(<EveryDayFits />);

	expect(screen.queryByRole("note")).toBeNull();
	expect(screen.queryByRole("table")).toBeNull();
});
