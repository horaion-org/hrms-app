import { composeStories } from "@storybook/react-vite";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fn } from "storybook/test";
import { describe, expect, it } from "vitest";
import { ApiProblemError } from "@/common/problem";
import type { LeaveHeadcountLimitDialogProps } from "@/features/leaveHeadcountLimits/LeaveHeadcountLimitDialog";
import * as stories from "./LeaveHeadcountLimitDialog.stories";

const {
	CompanyAdminAdds,
	DepartmentAdminAdds,
	EditByJobTitle,
	EditBetweenDates,
} = composeStories(stories);

type Save = LeaveHeadcountLimitDialogProps["onSave"];
const saving = (): ReturnType<typeof fn<Save>> =>
	fn<Save>(() => Promise.resolve());

const problem = (status: number, errorCode: string): ApiProblemError =>
	new ApiProblemError({
		message: "Refused",
		status,
		errorCode,
		fieldErrors: [],
		reason: "http",
	});

const add = (): HTMLElement =>
	screen.getByRole("button", { name: "Add limit" });
const tickAnnualLeave = (
	user: ReturnType<typeof userEvent.setup>
): Promise<void> =>
	user.click(screen.getByRole("checkbox", { name: "Annual leave" }));
const appliesTo = (): HTMLElement =>
	screen.getByRole("radiogroup", { name: /Applies to/ });

describe("LeaveHeadcountLimitDialog", () => {
	it("starts a new limit for the whole company, always, blocking, with no leave type ticked until one is chosen", async () => {
		const user = userEvent.setup();
		const onSave = saving();
		render(<CompanyAdminAdds onSave={onSave} />);

		expect(screen.getByRole("note")).toHaveTextContent(
			"At most 2 people on leave on the same day.Whole company · Always · Blocks"
		);
		await user.click(
			screen.getByRole("button", { name: "More How many can be on leave" })
		);
		const counted = screen.getByRole("group", { name: "Leave that counts" });
		expect(within(counted).getAllByRole("checkbox")).toHaveLength(3);
		for (const box of within(counted).getAllByRole("checkbox"))
			expect(box).not.toBeChecked();
		await user.click(add());
		expect(
			await screen.findByText("Choose at least one leave type.")
		).toBeVisible();
		expect(onSave).not.toHaveBeenCalled();

		await tickAnnualLeave(user);
		await user.click(add());

		await waitFor(() => {
			expect(onSave).toHaveBeenCalledWith({
				maxPeopleOnLeave: 3,
				appliesToBranchIds: [],
				appliesToDepartmentIds: [],
				appliesToJobTitleIds: [],
				periodStartDate: null,
				periodEndDate: null,
				repeatsEveryYear: false,
				countedLeaveTypeIds: ["lt-annual"],
				actionWhenLimitReached: "BLOCK_REQUEST",
			});
		});
	});

	it("limits chosen job titles, the preview following each choice", async () => {
		const user = userEvent.setup();
		const onSave = saving();
		render(<CompanyAdminAdds onSave={onSave} />);
		await tickAnnualLeave(user);
		const preview = screen.getByRole("note");

		await user.click(screen.getByRole("radio", { name: "Chosen job titles" }));
		expect(preview).toHaveTextContent("Chosen job titles · Always · Blocks");
		await user.click(add());
		expect(
			await screen.findByText("Choose at least one job title.")
		).toBeVisible();
		expect(onSave).not.toHaveBeenCalled();

		await user.click(screen.getByRole("button", { name: "Chosen job titles" }));
		expect(screen.getByRole("group", { name: "Kitchen" })).toBeVisible();
		await user.click(screen.getByRole("option", { name: "Cook" }));
		await user.keyboard("{Escape}");
		await user.click(screen.getByRole("radio", { name: "Warn" }));
		expect(preview).toHaveTextContent(
			"Cook: at most 2 on leave on the same day.Kitchen · Always · Warns"
		);
		await user.click(add());

		await waitFor(() => {
			expect(onSave).toHaveBeenCalledWith(
				expect.objectContaining({
					appliesToBranchIds: [],
					appliesToDepartmentIds: [],
					appliesToJobTitleIds: ["jt-cook"],
					actionWhenLimitReached: "ALLOW_WITH_WARNING",
				})
			);
		});
	});

	it("goes back from job titles to a branch, sending the branch alone", async () => {
		const user = userEvent.setup();
		const onSave = saving();
		render(<EditByJobTitle onSave={onSave} />);

		await user.click(screen.getByRole("radio", { name: "Chosen branches" }));
		await user.click(screen.getByRole("button", { name: "Chosen branches" }));
		await user.click(screen.getByRole("option", { name: "Orchard" }));
		await user.keyboard("{Escape}");
		await user.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(onSave).toHaveBeenCalledWith(
				expect.objectContaining({
					appliesToBranchIds: ["b-orchard"],
					appliesToDepartmentIds: [],
					appliesToJobTitleIds: [],
				})
			);
		});
	});

	it("asks for both dates between dates", async () => {
		const user = userEvent.setup();
		const onSave = saving();
		render(<CompanyAdminAdds onSave={onSave} />);

		await user.click(screen.getByRole("radio", { name: "Between dates" }));
		expect(screen.getByRole("note")).toHaveTextContent(
			"Whole company · Between dates · Blocks"
		);
		await user.click(add());
		expect(await screen.findAllByText("Choose a date.")).toHaveLength(2);
		expect(onSave).not.toHaveBeenCalled();
	});

	it("edits a yearly period, sending every field back", async () => {
		const user = userEvent.setup();
		const onSave = saving();
		render(<EditBetweenDates onSave={onSave} />);

		expect(screen.getByRole("dialog", { name: "Edit limit" })).toBeVisible();
		expect(screen.getByRole("note")).toHaveTextContent("No leave.");
		expect(screen.getByRole("note")).toHaveTextContent("every year");
		await user.click(
			screen.getByRole("checkbox", { name: "Repeat every year" })
		);
		await user.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(onSave).toHaveBeenCalledWith({
				maxPeopleOnLeave: 0,
				appliesToBranchIds: [],
				appliesToDepartmentIds: [],
				appliesToJobTitleIds: [],
				periodStartDate: "2026-12-24",
				periodEndDate: "2026-12-26",
				repeatsEveryYear: false,
				countedLeaveTypeIds: ["lt-annual", "lt-unpaid", "lt-sick"],
				actionWhenLimitReached: "BLOCK_REQUEST",
			});
		});
	});

	it("keeps an edited limit's leave type that was switched off since", async () => {
		const user = userEvent.setup();
		const onSave = saving();
		render(<EditByJobTitle onSave={onSave} />);

		expect(screen.getByRole("checkbox", { name: "Study leave" })).toBeChecked();
		expect(
			screen.getByRole("checkbox", { name: "Sick leave" })
		).not.toBeChecked();
		await user.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(onSave).toHaveBeenCalledWith(
				expect.objectContaining({
					countedLeaveTypeIds: ["lt-annual", "lt-study"],
				})
			);
		});
	});

	it("offers a department admin their department and its job titles only", () => {
		render(<DepartmentAdminAdds />);

		expect(
			within(appliesTo())
				.getAllByRole("radio")
				.map((radio) => radio.getAttribute("value"))
		).toEqual(["DEPARTMENTS", "EXTRA"]);
		expect(
			screen.getByRole("button", { name: "Chosen departments" })
		).toHaveTextContent("Kitchen");
	});

	it("leaves job titles out when there are none to offer", () => {
		render(<CompanyAdminAdds jobTitles={[]} />);
		expect(within(appliesTo()).getAllByRole("radio")).toHaveLength(3);
	});

	it("shows a refusal as the dialog's alert, or on the field at fault", async () => {
		const user = userEvent.setup();
		const onSave = fn<Save>()
			.mockRejectedValueOnce(problem(403, "LEAVE_HEADCOUNT_LIMIT_NOT_COVERED"))
			.mockRejectedValueOnce(
				problem(400, "INVALID_LEAVE_HEADCOUNT_LIMIT_PERIOD")
			);
		render(<EditBetweenDates onSave={onSave} />);

		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"You can only set limits for your own branches or departments."
		);

		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByText("Check the dates.")).toBeVisible();
	});
});
