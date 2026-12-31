import { composeStories } from "@storybook/react-vite";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import * as stories from "./FullDaysNotice.stories";

const { Blocked, Warned, ForSomeoneElse, NoLeaveAllowed, NoneFull } =
	composeStories(stories);

it("given_blockedDays_when_shown_then_namesThemAndAsksForOthers", () => {
	render(<Blocked />);
	expect(screen.getByRole("alert")).toHaveTextContent(
		/^Full for Bell Attendant \(2 of 2\): .*13.* and .*14.*\. Pick other days\.$/
	);
});

it("given_warnedDays_when_shown_then_saysTheManagerMustApprove", () => {
	render(<Warned />);
	expect(screen.getByRole("note")).toHaveTextContent(
		/^Full for Bell Attendant .*\. You can still apply\. Your manager must approve\.$/
	);
});

it("given_someoneElsesFullDays_when_shown_then_statesOnlyTheFact", () => {
	render(<ForSomeoneElse />);
	expect(screen.getByRole("note")).toHaveTextContent(
		/^Full for Bell Attendant \(2 of 2\): .*14[^.]*\.$/
	);
});

it("given_noLeaveAllowed_when_shown_then_saysNoLeaveWithoutACount", () => {
	render(<NoLeaveAllowed />);
	expect(screen.getByRole("alert")).toHaveTextContent(
		/^No leave: .*31.*\. Pick other days\.$/
	);
});

it("given_noFullDay_when_shown_then_saysNothing", () => {
	render(<NoneFull />);
	expect(screen.queryByRole("alert")).toBeNull();
	expect(screen.queryByRole("note")).toBeNull();
});
