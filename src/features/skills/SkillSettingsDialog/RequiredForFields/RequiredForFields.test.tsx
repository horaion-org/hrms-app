import { composeStories } from "@storybook/react-vite";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import * as stories from "./RequiredForFields.stories";

const { Nobody, EveryoneFromAge, ChosenGrades, NoGradeChosen } =
	composeStories(stories);

it("given_nobody_when_shown_then_threeChoicesAndNoDayOrAge", () => {
	render(<Nobody />);

	expect(screen.getByRole("radio", { name: "Nobody" })).toBeChecked();
	expect(screen.getAllByRole("radio")).toHaveLength(3);
	expect(screen.queryByText("From age")).not.toBeInTheDocument();
	expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
});

it("given_everyoneFromAge_when_shown_then_theDayAndAgeAreOfferedWithoutGrades", () => {
	render(<EveryoneFromAge />);

	expect(screen.getByRole("radio", { name: "Everyone" })).toBeChecked();
	expect(screen.getByRole("spinbutton", { name: "From age" })).toHaveValue(60);
	expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
});

it("given_nobody_when_chosenGradesIsPicked_then_everyActiveGradeIsOfferedUnticked", async () => {
	const user = userEvent.setup();
	render(<Nobody />);

	await user.click(screen.getByRole("radio", { name: "Chosen grades" }));

	expect(screen.getAllByRole("checkbox")).toHaveLength(5);
	expect(
		screen.getByRole("checkbox", { name: "SO · Security Officer" })
	).not.toBeChecked();
	expect(screen.getByRole("spinbutton", { name: "From age" })).toBeVisible();
});

it("given_chosenGrades_when_thisGradeAndAboveIsAdded_then_itAndEveryHigherGradeAreTicked", async () => {
	const user = userEvent.setup();
	render(<NoGradeChosen />);
	await user.click(
		screen.getByRole("checkbox", { name: "SO · Security Officer" })
	);

	await user.click(
		screen.getByRole("button", { name: "Add this grade and above" })
	);
	await user.click(
		await screen.findByRole("option", { name: "SS · Security Supervisor" })
	);

	const ticked = screen
		.getAllByRole("checkbox")
		.filter((box) => (box as HTMLInputElement).checked)
		.map((box) => box.getAttribute("name"));
	expect(ticked).toEqual([
		"story-grades-grade-so",
		"story-grades-grade-ss",
		"story-grades-grade-sss",
		"story-grades-grade-cso",
	]);
});

it("given_chosenGrades_when_aGradeIsUnticked_then_onlyItIsDropped", async () => {
	const user = userEvent.setup();
	render(<ChosenGrades />);

	await user.click(
		screen.getByRole("checkbox", { name: "SSS · Senior Security Supervisor" })
	);

	expect(
		screen.getByRole("checkbox", { name: "SS · Security Supervisor" })
	).toBeChecked();
	expect(
		screen.getByRole("checkbox", { name: "SSS · Senior Security Supervisor" })
	).not.toBeChecked();
});

it("given_noGradeChosen_when_shown_then_theRefusalShowsUnderTheGrades", () => {
	render(<NoGradeChosen />);

	expect(screen.getByText("Choose at least one grade.")).toBeVisible();
});
