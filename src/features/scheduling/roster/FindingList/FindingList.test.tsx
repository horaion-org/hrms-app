import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import { beforeAll, describe, expect, it, vi } from "vitest";
import en from "@/assets/locales/en/translations.json";
import { frozenConstraintsFixture } from "@/features/scheduling/constraints/fixtures";
import { FindingList } from "@/features/scheduling/roster/FindingList";
import type { Finding } from "@/features/scheduling/roster/findings/finding";
import { findingNames } from "@/features/scheduling/roster/findings/findingNames";
import {
	findingsOfEveryKindFixture,
	scheduleAssignmentsFixture,
} from "@/features/scheduling/schedules/fixtures";
import { frozenShiftsFixture } from "@/features/scheduling/shifts/fixtures";

beforeAll(async () => {
	await createInstance()
		.use(initReactI18next)
		.init({
			lng: "en",
			resources: { en: { translation: en } },
			interpolation: { escapeValue: false },
		});
});

const findings = findingsOfEveryKindFixture();
const names = findingNames(findings, {
	assignments: scheduleAssignmentsFixture(),
	shifts: frozenShiftsFixture(),
	constraints: frozenConstraintsFixture(),
});
const morningCover: Finding = {
	kind: "conflict",
	conflict: findings.conflicts[0]!,
};

describe("FindingList", () => {
	it("given_aNotClearedDay_when_listed_then_saysNotClearedAndTheFirstReasonsSkill", () => {
		const notCleared: Finding = {
			kind: "notCleared",
			membershipId: "m-1",
			date: "2026-10-13",
			problems: [
				{
					kind: "ABOVE_HELD_GRADE",
					skillId: null,
					skillName: null,
					jobTitleGradeCode: "SS",
					heldGradeCode: "SO",
				},
			],
		};
		render(
			<FindingList
				names={names}
				findings={[
					{
						...notCleared,
						problems: [
							{
								kind: "REQUIRED_SKILL_EXPIRED",
								skillId: "skill-licence",
								skillName: "Security Officer Licence",
								jobTitleGradeCode: null,
								heldGradeCode: null,
							},
						],
					},
					notCleared,
				]}
			/>
		);

		expect(
			screen.getByText("Not cleared: Security Officer Licence")
		).toBeVisible();
		expect(screen.getByText("Not cleared: SS")).toBeVisible();
	});

	it("given_findCoverAndAShiftLeftShort_when_listed_then_aFindCoverButtonForItsShiftAndDay", async () => {
		const onFindCover = vi.fn();
		render(
			<FindingList
				findings={[morningCover]}
				names={names}
				onFindCover={onFindCover}
			/>
		);

		await userEvent.click(screen.getByRole("button", { name: "Find cover" }));

		expect(onFindCover).toHaveBeenCalledWith({
			shiftId: findings.conflicts[0]!.shiftUuids[0],
			day: "2026-10-17",
		});
	});

	it("given_findCoverAndAHoleAboutOnePerson_when_listed_then_noButton", () => {
		const aboutBen: Finding = {
			kind: "conflict",
			conflict: { ...findings.conflicts[0]!, employeeUuid: "mp-2" },
		};
		render(
			<FindingList findings={[aboutBen]} names={names} onFindCover={vi.fn()} />
		);

		expect(screen.queryByRole("button")).toBeNull();
	});

	it("given_noFindCover_when_listed_then_noButton", () => {
		render(<FindingList findings={[morningCover]} names={names} />);

		expect(screen.queryByRole("button")).toBeNull();
	});

	it("given_aShiftLeftShort_when_listed_then_namesTheShiftWhenHowShortAndWhichRule", () => {
		render(<FindingList findings={[morningCover]} names={names} />);

		const item = screen.getByRole("listitem");
		// The engine's own sentence repeats the line, so it is left out.
		expect(item).toHaveTextContent(
			/^Front Desk AM 09:00 – 15:00•1 Front Desk Staff shortRule: Morning cover/
		);
		expect(
			screen.queryByText("Front Desk AM is one Front Desk Staff short.")
		).toBeNull();
	});

	it("given_showDates_when_listed_then_eachFindingSaysItsDay", () => {
		render(
			<FindingList
				showDates
				names={names}
				findings={[
					morningCover,
					{ kind: "message", date: "2026-10-18", message: "Alone." },
					{ kind: "message", date: null, message: "Tired." },
				]}
			/>
		);

		const [conflict, dated, undated] = screen.getAllByRole("listitem");
		expect(conflict).toHaveTextContent(
			"Sat, Oct 17, Front Desk AM 09:00 – 15:00"
		);
		expect(dated).toHaveTextContent("Sun, Oct 18Alone.");
		expect(undated).toHaveTextContent(/^Tired\.$/);
	});

	it("given_diagnostics_when_listed_then_theAppsSentenceAloneOrElseTheEnginesWordsQuoted", () => {
		const dead = findings.diagnostics.find(
			({ code }) => code === "DEAD_SHIFT"
		)!;
		const unknown = findings.diagnostics.find(
			({ code }) => code === "SHIFT_TOO_SHORT"
		)!;
		render(
			<FindingList
				names={names}
				findings={[
					{ kind: "diagnostic", diagnostic: dead },
					{ kind: "diagnostic", diagnostic: unknown },
				]}
			/>
		);

		const [known, other] = screen.getAllByRole("listitem");
		expect(known).toHaveTextContent(
			/^No one in this schedule can take Breakfast Prep\.$/
		);
		expect(other).toHaveTextContent(
			/^Shift Lunch Rush is shorter than one block\.$/
		);
		expect(
			screen.getByText("Shift Lunch Rush is shorter than one block.").tagName
		).toBe("Q");
	});

	it("given_findingsOfEachTone_when_listed_then_eachLeadsWithItsOutlineIcon", () => {
		const info = findings.diagnostics.find(
			({ code }) => code === "SHIFT_TOO_SHORT"
		)!;
		render(
			<FindingList
				findings={[morningCover, { kind: "diagnostic", diagnostic: info }]}
				names={names}
			/>
		);

		const [note, information] = screen
			.getAllByRole("listitem")
			.map((item) => item.querySelector("svg"));
		expect(note).toHaveAttribute("aria-hidden", "true");
		expect(note).toHaveClass("text-warning-900");
		expect(information).toHaveClass("text-ink-blue-700");
	});
});
