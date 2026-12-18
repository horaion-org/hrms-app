import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it, vi } from "vitest";
import { ApiProblemError } from "@/common/problem";
import type { IsoDate } from "@/components/forms/Calendar";
import { authTestI18n } from "@/features/auth/testingI18n";
import { gradeLadderFixture } from "@/features/grades/fixtures";
import { GradeEntryDialog } from "@/features/people/GradeEntryDialog";

type Entry = { gradeId: string; effectiveFrom: IsoDate };

const show = (onSubmit: (entry: Entry) => Promise<void>): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<GradeEntryDialog
				grades={gradeLadderFixture()}
				name="Kent Chua"
				onClose={vi.fn()}
				onSubmit={onSubmit}
			/>
		</I18nextProvider>
	);
};

const chooseGrade = async (option: string): Promise<void> => {
	await userEvent.click(screen.getByRole("button", { name: /^Grade/ }));
	await userEvent.click(await screen.findByRole("option", { name: option }));
};

describe("GradeEntryDialog", () => {
	it("asks for a grade before sending", async () => {
		const onSubmit = vi.fn(() => Promise.resolve());
		show(onSubmit);
		const dialog = screen.getByRole("dialog", { name: "Add grade" });

		await userEvent.click(
			within(dialog).getByRole("button", { name: "Add grade" })
		);

		expect(await within(dialog).findByText("Choose a grade.")).toBeVisible();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it("sends the chosen grade from today", async () => {
		const onSubmit = vi.fn<(entry: Entry) => Promise<void>>(() =>
			Promise.resolve()
		);
		show(onSubmit);
		const dialog = screen.getByRole("dialog", { name: "Add grade" });

		await chooseGrade("SSO · Senior Security Officer");
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Add grade" })
		);

		await waitFor(() => {
			expect(onSubmit).toHaveBeenCalledTimes(1);
		});
		const [entry] = onSubmit.mock.calls[0] ?? [];
		expect(entry?.gradeId).toBe("grade-sso");
		expect(entry?.effectiveFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
	});

	it("shows a day that already starts a grade on the From field", async () => {
		show(() =>
			Promise.reject(
				new ApiProblemError({
					message: "API says no",
					status: 409,
					errorCode: "MEMBER_GRADE_DATE_TAKEN",
					fieldErrors: [],
					reason: "http",
				})
			)
		);
		const dialog = screen.getByRole("dialog", { name: "Add grade" });

		await chooseGrade("SO · Security Officer");
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Add grade" })
		);

		expect(
			await within(dialog).findByText("A grade already starts on this date.")
		).toBeVisible();
		expect(dialog).toBeInTheDocument();
	});
});
