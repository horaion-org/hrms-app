import { composeStories } from "@storybook/react-vite";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import * as stories from "./FullDaysNotice.stories";

const { Blocked, NoneFull } = composeStories(stories);

it("given_blockedDays_when_shown_then_namesThemAndAsksForOthers", () => {
	render(<Blocked />);
	expect(screen.getByRole("alert")).toHaveTextContent(
		/^Full for Bell Attendant \(2 of 2\): .*13.* and .*14.*\. Pick other days\.$/
	);
});

it("given_noFullDay_when_shown_then_saysNothing", () => {
	render(<NoneFull />);
	expect(screen.queryByRole("alert")).toBeNull();
});
