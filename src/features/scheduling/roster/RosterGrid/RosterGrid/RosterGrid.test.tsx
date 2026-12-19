import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import { beforeAll, describe, expect, it, vi } from "vitest";
import en from "@/assets/locales/en/translations.json";
import { daysOf } from "@/common/weeks";
import { RosterGrid } from "@/features/scheduling/roster/RosterGrid";
import { rosterFromAssignments } from "@/features/scheduling/roster/roster";
import { daysBeforeByMemberOf } from "@/features/scheduling/roster/weeksBeforeRun";
import { placeFindings } from "@/features/scheduling/roster/findings/findingsOnGrid";
import {
	findingsOfEveryKindFixture,
	scheduleAssignmentsFixture,
	workedAroundLeaveFixture,
} from "@/features/scheduling/schedules/fixtures";

beforeAll(async () => {
	await createInstance()
		.use(initReactI18next)
		.init({ lng: "en", resources: { en: { translation: en } } });
});

describe("RosterGrid", () => {
	const week = daysOf("2026-10-12");
	const rows = rosterFromAssignments(scheduleAssignmentsFixture(), {
		start: "2026-10-12",
		end: "2026-10-18",
	});

	it("when_rendered_then_showsEachMembersShiftsAbsentDaysAndLeave", () => {
		render(<RosterGrid days={week} rows={rows} />);

		expect(screen.queryByRole("button", { name: /Collapse/ })).toBeNull();
		const ben = screen.getByRole("row", { name: /Ben Ong/ });
		expect(within(ben).getAllByRole("button")).toHaveLength(4);
		expect(within(ben).getAllByText("LEAVE")).toHaveLength(2);
		expect(within(ben).getAllByText("Absent")).toHaveLength(1);
		expect(ben).toHaveTextContent("Front Desk Staff");
		expect(ben).toHaveTextContent("16 hrs");
		expect(
			within(ben).getByRole("button", {
				name: "Ben Ong, Fri 11:00 – 13:00",
			})
		).toHaveTextContent("11:00 – 13:00Lunch RushCashier");
		expect(screen.getAllByRole("row")).toHaveLength(4);
	});

	it("given_nonWorkingDaysByType_when_rendered_then_namesEachTypeInTheOffLook", () => {
		const typed = rosterFromAssignments(
			scheduleAssignmentsFixture().map((assignment) =>
				assignment.member?.displayName === "Chen Wei" && assignment.off
					? { ...assignment, dayType: "PUBLIC_HOLIDAY_OFF" }
					: assignment
			),
			{ start: "2026-10-12", end: "2026-10-18" }
		);

		const { rerender } = render(<RosterGrid days={week} rows={typed} />);

		const aisha = screen.getByRole("row", { name: /Aisha Rahman/ });
		const ben = screen.getByRole("row", { name: /Ben Ong/ });
		const chen = screen.getByRole("row", { name: /Chen Wei/ });
		const tiles = [
			within(aisha).getByText("Day off"),
			within(aisha).getByText("Rest day"),
			within(ben).getByText("Absent"),
			within(chen).getByText("Public holiday off"),
		];
		for (const tile of tiles) expect(tile).toHaveClass("bg-neutral-100");

		rerender(<RosterGrid days={week} rows={typed} onDaySelect={vi.fn()} />);

		expect(
			screen.getByRole("button", { name: "Aisha Rahman, Sun: Rest day" })
		).toBeInTheDocument();
	});

	it("given_outsideDays_when_shown_then_greyedSayingNotInThisScheduleAndNotClickable", async () => {
		const user = userEvent.setup();
		const onDaySelect = vi.fn();
		const onAssignmentSelect = vi.fn();
		const part = rosterFromAssignments(scheduleAssignmentsFixture(), {
			start: "2026-10-15",
			end: "2026-10-18",
		});
		render(
			<RosterGrid
				days={week}
				outsideDays={week.slice(0, 3)}
				rows={part}
				onAssignmentSelect={onAssignmentSelect}
				onDaySelect={onDaySelect}
			/>
		);

		const row = screen.getAllByRole("row")[1]!;
		const cells = within(row).getAllByRole("cell");
		for (const cell of cells.slice(0, 3)) {
			expect(cell).toHaveTextContent("Not in these days");
			expect(within(cell).queryByRole("button")).toBeNull();
		}
		await user.click(within(cells[0]!).getByText("Not in these days"));
		expect(onDaySelect).not.toHaveBeenCalled();
		expect(onAssignmentSelect).not.toHaveBeenCalled();
		expect(cells[3]).not.toHaveTextContent("Not in these days");
	});

	it("given_daysBeforeTheRun_when_shown_then_mutedReadOnlyTilesWithTheirWords", async () => {
		const user = userEvent.setup();
		const onDaySelect = vi.fn();
		const onAssignmentSelect = vi.fn();
		const part = rosterFromAssignments(scheduleAssignmentsFixture(), {
			start: "2026-10-15",
			end: "2026-10-18",
		});
		render(
			<RosterGrid
				beforeRunDays={week.slice(0, 3)}
				days={week}
				rows={part}
				daysBeforeByMember={daysBeforeByMemberOf([
					{
						memberProfileId: "mp-1",
						date: "2026-10-12",
						what: {
							kind: "shift",
							name: "Night",
							start: "22:00",
							end: "06:00",
						},
						enteredByHand: true,
					},
				])}
				onAssignmentSelect={onAssignmentSelect}
				onDaySelect={onDaySelect}
			/>
		);

		const aisha = screen.getByRole("row", { name: /Aisha Rahman/ });
		const cells = within(aisha).getAllByRole("cell");
		expect(cells[0]).toHaveTextContent("22:00 – 06:00NightEntered");
		expect(cells[0]).toHaveClass("bg-neutral-100");
		expect(within(cells[1]!).getByText(/not known/)).toHaveClass("sr-only");
		for (const cell of cells.slice(0, 3)) {
			expect(cell).not.toHaveTextContent("Not in these days");
			expect(within(cell).queryByRole("button")).toBeNull();
		}
		await user.click(within(cells[0]!).getByText("Night"));
		expect(onDaySelect).not.toHaveBeenCalled();
		expect(onAssignmentSelect).not.toHaveBeenCalled();
		expect(screen.getByRole("columnheader", { name: /Mon/ })).toHaveClass(
			"bg-neutral-100"
		);
		// The run's days still count their hours.
		expect(aisha).toHaveTextContent(/hrs?/);
	});

	it("given_aWeekWhollyBeforeTheRun_when_shown_then_noHoursInTheRowHeaders", () => {
		render(
			<RosterGrid
				beforeRunDays={week}
				days={week}
				daysBeforeByMember={new Map()}
				rows={rows}
			/>
		);

		const aisha = screen.getByRole("row", { name: /Aisha Rahman/ });
		expect(aisha).not.toHaveTextContent(/\d+ hrs?/);
		expect(within(aisha).getAllByText(/not known/)).toHaveLength(7);
	});

	it("given_aNonWorkingDayWithoutAType_when_rendered_then_showsOff", () => {
		const untyped = rosterFromAssignments(
			scheduleAssignmentsFixture().map((assignment) =>
				assignment.offReason === "OFF"
					? { ...assignment, dayType: null }
					: assignment
			),
			{ start: "2026-10-12", end: "2026-10-18" }
		);

		render(<RosterGrid days={week} rows={untyped} />);

		const aisha = screen.getByRole("row", { name: /Aisha Rahman/ });
		expect(within(aisha).getAllByText("OFF")).toHaveLength(2);
	});

	it("given_aShownDay_when_rendered_then_hidesEveryOtherDaysColumnBelowMd", () => {
		render(<RosterGrid days={week} rows={rows} shownDay="2026-10-14" />);

		const headers = screen.getAllByRole("columnheader").slice(1);
		expect(headers).toHaveLength(7);
		headers.forEach((header, index) => {
			if (week[index] === "2026-10-14")
				expect(header).not.toHaveClass("hidden");
			else expect(header).toHaveClass("hidden", "md:table-cell");
		});
		const ben = screen.getByRole("row", { name: /Ben Ong/ });
		const cells = within(ben).getAllByRole("cell");
		expect(
			cells.filter((cell) => !cell.classList.contains("hidden"))
		).toHaveLength(1);
		expect(screen.getByRole("table")).toHaveClass("md:min-w-200");
		expect(screen.getByRole("table")).not.toHaveClass("min-w-200");
	});

	it("given_noShownDay_when_rendered_then_showsTheWholeWeekAtEveryWidth", () => {
		render(<RosterGrid days={week} rows={rows} />);

		expect(
			screen
				.getAllByRole("columnheader")
				.filter((header) => header.classList.contains("hidden"))
		).toHaveLength(0);
		expect(screen.getByRole("table")).toHaveClass("min-w-200");
	});

	it("given_aShiftWorkedAsTheMembersOwnJobTitle_when_rendered_then_leavesOutTheRepeatedRole", () => {
		render(<RosterGrid days={week} rows={rows} />);

		expect(
			screen.getByRole("button", { name: "Aisha Rahman, Mon 09:00 – 15:00" })
		).toHaveTextContent(/^09:00 – 15:00Front Desk AM$/);
		expect(
			screen.getByRole("button", { name: "Ben Ong, Fri 11:00 – 13:00" })
		).toHaveTextContent(/Cashier$/);
	});

	it("given_leaveNamedByItsType_when_rendered_then_showsTheTypeInsteadOfLeave", () => {
		const named = rosterFromAssignments(
			scheduleAssignmentsFixture().map((assignment) =>
				assignment.offReason === "LEAVE"
					? { ...assignment, leaveTypeName: "Sick leave" }
					: assignment
			),
			{ start: "2026-10-12", end: "2026-10-18" }
		);

		render(<RosterGrid days={week} rows={named} />);

		const ben = screen.getByRole("row", { name: /Ben Ong/ });
		expect(within(ben).getAllByText("Sick leave")).toHaveLength(2);
		expect(within(ben).queryByText("LEAVE")).toBeNull();
		expect(within(ben).getAllByText("Absent")).toHaveLength(1);
	});

	it("given_partDayLeaveOnALeaveDay_when_rendered_then_putsItsTimeOnASecondLine", () => {
		const partDay = rosterFromAssignments(
			scheduleAssignmentsFixture().map((assignment) =>
				assignment.offReason === "LEAVE"
					? {
							...assignment,
							leaveTypeName: "Annual leave",
							leaveDurationName: "Morning",
							leaveStartTime: "07:00",
							leaveEndTime: "11:00",
						}
					: assignment
			),
			{ start: "2026-10-12", end: "2026-10-18" }
		);

		render(<RosterGrid days={week} rows={partDay} />);

		const ben = screen.getByRole("row", { name: /Ben Ong/ });
		expect(within(ben).getAllByText("07:00–11:00").length).toBeGreaterThan(0);
		expect(within(ben).getAllByText("Annual leave").length).toBeGreaterThan(0);
		// Each line keeps to one line, cut short in a narrow cell instead of spilling out of its tile.
		for (const line of [
			...within(ben).getAllByText("07:00–11:00"),
			...within(ben).getAllByText("Annual leave"),
		])
			expect(line).toHaveClass("truncate");
	});

	it("given_aShiftKeptAroundLeaveInTheMiddle_when_rendered_then_theTileShowsBothPiecesWorked", () => {
		const rows = rosterFromAssignments(
			[workedAroundLeaveFixture(), ...scheduleAssignmentsFixture().slice(1)],
			{ start: "2026-10-12", end: "2026-10-18" }
		);

		render(<RosterGrid days={week} rows={rows} />);

		const aisha = screen.getByRole("row", { name: /Aisha Rahman/ });
		expect(
			within(aisha).getByText("09:00 – 11:00 · 13:00 – 15:00")
		).toBeInTheDocument();
	});

	it("when_aTileIsChosen_then_reportsTheMemberDayAndShift", async () => {
		const user = userEvent.setup();
		const onAssignmentSelect = vi.fn();
		render(
			<RosterGrid
				days={week}
				rows={rows}
				selectedShiftId="a-mp-1-2026-10-13"
				onAssignmentSelect={onAssignmentSelect}
			/>
		);

		expect(
			screen.getByRole("button", { name: "Aisha Rahman, Tue 09:00 – 15:00" })
		).toHaveAttribute("aria-pressed", "true");
		await user.click(
			screen.getByRole("button", { name: "Chen Wei, Mon 14:00 – 22:00" })
		);

		expect(onAssignmentSelect).toHaveBeenCalledWith(
			expect.objectContaining({ key: "m-3" }),
			"2026-10-12",
			expect.objectContaining({ assignmentId: "a-mp-3-2026-10-12" })
		);
	});

	it("when_aMemberIsGone_then_namesThemAFormerMember", () => {
		render(
			<RosterGrid
				days={week}
				rows={[{ ...rows[0]!, name: null, jobTitle: null }]}
			/>
		);

		const row = screen.getByRole("row", { name: /Former member/ });
		expect(row).toHaveTextContent("EMP-001");
	});

	it("when_findingsAreGiven_then_countsEachRowAndDayAndDotsTheCellInItsTile", async () => {
		const user = userEvent.setup();
		const onShowIssues = vi.fn();
		render(
			<RosterGrid
				days={week}
				findings={placeFindings(findingsOfEveryKindFixture(), week)}
				rows={rows}
				onShowIssues={onShowIssues}
			/>
		);

		const ben = screen.getByRole("row", { name: /Ben Ong/ });
		expect(
			within(ben).getByRole("button", {
				name: "Ben Ong: 3 issues. Show in Issues",
			})
		).toHaveTextContent("3");
		// Chen's row counts the issue on his Sunday.
		expect(
			screen.getByRole("button", {
				name: "Chen Wei: 1 issue. Show in Issues",
			})
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", {
				name: "Friday, October 16: 3 issues. Show in Issues",
			})
		).toBeInTheDocument();
		// Saturday holds only a shift left short, so its count is the people it is short.
		const saturday = screen.getByRole("button", {
			name: "Saturday, October 17: 1 person short. Show in Issues",
		});
		await user.click(saturday);
		expect(onShowIssues).toHaveBeenCalledWith(
			{ kind: "date", date: "2026-10-17" },
			saturday
		);
		const chensSunday = screen.getByRole("button", {
			name: "Chen Wei, Sun 14:00 – 22:00, needs a look: 1",
		});
		expect(chensSunday.querySelector("[aria-hidden='true']")).toHaveClass(
			"bg-warning-900"
		);
		// The cell's words open with the tile; it has no count of its own.
		expect(
			screen.getAllByRole("button", { name: / issues?\. Show in Issues$/ })
		).toHaveLength(3);
	});

	it("given_aDayChangedByHand_when_rendered_then_ringsItUnlessAnIssuesDotWins", () => {
		const findings = findingsOfEveryKindFixture();
		render(
			<RosterGrid
				days={week}
				editedDays={new Set(["m-1|2026-10-12", "m-3|2026-10-18"])}
				findings={placeFindings(findings, week)}
				rows={rows}
			/>
		);

		const changed = screen.getByRole("button", {
			name: "Aisha Rahman, Mon 09:00 – 15:00, changed",
		});
		expect(changed.querySelector("[aria-hidden='true']")).toHaveClass(
			"ring-ink-blue-700"
		);
		const both = screen.getByRole("button", {
			name: "Chen Wei, Sun 14:00 – 22:00, changed, needs a look: 1",
		});
		expect(both.querySelectorAll("[aria-hidden='true']")).toHaveLength(1);
		expect(both.querySelector("[aria-hidden='true']")).toHaveClass(
			"bg-warning-900"
		);
	});

	it("given_aMembersOwnRoster_when_theirLeaveIsRequested_then_saysItInTheTileWithNoDot", () => {
		const own = rosterFromAssignments(
			scheduleAssignmentsFixture().map((assignment) =>
				assignment.assignmentId === "a-mp-1-2026-10-13"
					? { ...assignment, flag: "LEAVE_REQUESTED" as const }
					: assignment
			),
			{ start: "2026-10-12", end: "2026-10-18" }
		);

		render(<RosterGrid days={week} rows={own} showsIssues={false} />);

		const tile = screen.getByRole("button", {
			name: "Aisha Rahman, Tue 09:00 – 15:00, Leave requested",
		});
		expect(tile).toHaveTextContent(/Leave requested$/);
		expect(tile.querySelector("[aria-hidden='true']")).toBeNull();
	});

	it("given_aShiftOnARestDay_when_rendered_then_saysItInTheTileWithNoDot", () => {
		render(<RosterGrid days={week} rows={rows} />);

		const chen = screen.getByRole("row", { name: /Chen Wei/ });
		const tile = within(chen).getByRole("button", {
			name: /^Chen Wei, Sat .*, On rest day$/,
		});
		expect(tile).toHaveTextContent(/On rest day$/);
		expect(tile.querySelector("[aria-hidden='true']")).toBeNull();
		expect(within(chen).getAllByText("On rest day")).toHaveLength(1);
	});

	it("when_noFindingsAreGiven_then_marksNothing", () => {
		render(<RosterGrid days={week} rows={rows} onShowIssues={vi.fn()} />);

		expect(
			screen.queryByRole("button", { name: / issues?\. Show in Issues$/ })
		).toBeNull();
	});

	it("given_aMembersOwnRoster_when_findingsAreGiven_then_countsNothing", () => {
		render(
			<RosterGrid
				days={week}
				findings={placeFindings(findingsOfEveryKindFixture(), week)}
				rows={rows}
				showsIssues={false}
				onShowIssues={vi.fn()}
			/>
		);

		expect(
			screen.queryByRole("button", { name: / issues?\. Show in Issues$/ })
		).toBeNull();
		expect(
			screen.getByRole("button", { name: "Chen Wei, Sun 14:00 – 22:00" })
		).toBeInTheDocument();
	});

	it("given_aDayNote_when_rendered_then_dotsTheTileAndLeavesTheWordsToItsPanel", () => {
		const noted = scheduleAssignmentsFixture().map((assignment, index) =>
			index === 0
				? {
						...assignment,
						uncoveredShift: {
							shiftId: "s1",
							name: "Morning",
							group: "Day",
							colour: "#112233",
							startTime: "09:00",
							endTime: "17:00",
							unpaidBreakMinutes: 0,
							carriesOvertime: false,
							postId: null,
						},
					}
				: assignment
		);

		render(
			<RosterGrid
				days={daysOf("2026-10-12")}
				rows={rosterFromAssignments(noted, {
					start: "2026-10-12",
					end: "2026-10-18",
				})}
				onAssignmentSelect={vi.fn()}
			/>
		);

		expect(screen.queryByText("Needs cover: Morning")).toBeNull();
		expect(
			screen.getByRole("button", {
				name: "Aisha Rahman, Mon 09:00 – 15:00, needs a look: 1",
			})
		).toBeInTheDocument();
	});

	it("given_anOpenPanel_when_compact_then_tilesShowTheTimeOnlyAtOneHeight", () => {
		render(<RosterGrid compact days={week} rows={rows} />);

		const ben = screen.getByRole("row", { name: /Ben Ong/ });
		expect(
			within(ben).getByRole("button", { name: "Ben Ong, Fri 11:00 – 13:00" })
		).toHaveTextContent(/^11:00 – 13:00$/);
		for (const tile of within(ben).getAllByText(/^(Absent|LEAVE)$/))
			expect(tile).toHaveClass("h-10");
	});

	it("when_theDaysScroll_then_theStaffColumnStaysPinned", () => {
		render(<RosterGrid days={week} rows={rows} />);

		expect(screen.getByRole("columnheader", { name: "Staff" })).toHaveClass(
			"sticky",
			"left-0"
		);
		expect(screen.getByRole("rowheader", { name: /Ben Ong/ })).toHaveClass(
			"sticky",
			"left-0"
		);
	});

	it("given_anOfferedDayOff_when_rendered_then_itsLabelSaysTheOfferButTheTileIsUnmarked", () => {
		render(
			<RosterGrid
				days={week}
				offeredDays={new Map([["m-1|2026-10-17", "15:30"]])}
				rows={rows}
				showsIssues={false}
			/>
		);

		const aisha = screen.getByRole("row", { name: /Aisha Rahman/ });
		expect(
			within(aisha).getByText(
				"Aisha Rahman, Sat: Day off, shift offered, answer by 15:30"
			)
		).toHaveClass("sr-only");
	});

	/** A change under review: Aisha's Monday shift and Saturday off. */
	const previewed = new Set(["m-1|2026-10-12", "m-1|2026-10-17"]);

	it("given_aChangeUnderReview_when_rendered_then_itsDaysAreRingedTintedAndSaidToChange", () => {
		render(<RosterGrid days={week} previewDays={previewed} rows={rows} />);

		const aisha = screen.getByRole("row", { name: /Aisha Rahman/ });
		const shift = within(aisha).getByRole("button", {
			name: "Aisha Rahman, Mon 09:00 – 15:00, will change",
		});
		const dayOff = within(aisha).getByText(
			"Aisha Rahman, Sat: Day off, will change"
		);
		expect(dayOff).toHaveClass("sr-only");
		for (const touched of [shift, dayOff]) {
			const cell = touched.closest("td");
			expect(cell).toHaveClass(
				"bg-ink-blue-50",
				"outline-solid",
				"outline-ink-blue-700"
			);
			expect(cell).not.toHaveClass("opacity-40", "outline-dashed");
		}
	});

	it("given_aChangeUnderReview_when_rendered_then_onlyTheOtherDayCellsDimUntilItEnds", () => {
		const { container, rerender } = render(
			<RosterGrid days={week} previewDays={previewed} rows={rows} />
		);

		const dayCells = Array.from(container.querySelectorAll("td"));
		const dimmed = dayCells.filter((cell) =>
			cell.classList.contains("opacity-40")
		);
		expect(dimmed).toHaveLength(dayCells.length - previewed.size);
		for (const header of [
			...screen.getAllByRole("rowheader"),
			...screen.getAllByRole("columnheader"),
		])
			expect(header).not.toHaveClass("opacity-40");

		rerender(<RosterGrid days={week} previewDays={new Set()} rows={rows} />);

		expect(container.querySelectorAll("td.opacity-40")).toHaveLength(0);
	});

	it("given_aChangeUnderReview_when_itStartsOrItsDaysChange_then_scrollsItsFirstCellIntoViewOnce", () => {
		const scrollIntoView = vi.fn();
		Element.prototype.scrollIntoView = scrollIntoView;
		try {
			const { container, rerender } = render(
				<RosterGrid days={week} rows={rows} />
			);
			expect(scrollIntoView).not.toHaveBeenCalled();

			// Chen's Sunday is listed first, but Aisha's row comes first in the grid.
			rerender(
				<RosterGrid
					days={week}
					previewDays={new Set(["m-3|2026-10-18", "m-1|2026-10-17"])}
					rows={rows}
				/>
			);
			expect(scrollIntoView).toHaveBeenCalledTimes(1);
			expect(scrollIntoView).toHaveBeenCalledWith({
				block: "nearest",
				inline: "nearest",
			});
			expect(scrollIntoView.mock.contexts[0]).toBe(
				container.querySelector('[data-cell="m-1|2026-10-17"]')
			);

			// The same days in a new set do not scroll again.
			rerender(
				<RosterGrid
					days={week}
					previewDays={new Set(["m-1|2026-10-17", "m-3|2026-10-18"])}
					rows={rows}
				/>
			);
			expect(scrollIntoView).toHaveBeenCalledTimes(1);

			rerender(
				<RosterGrid
					days={week}
					previewDays={new Set(["m-3|2026-10-18"])}
					rows={rows}
				/>
			);
			expect(scrollIntoView).toHaveBeenCalledTimes(2);
			expect(scrollIntoView.mock.contexts[1]).toBe(
				container.querySelector('[data-cell="m-3|2026-10-18"]')
			);
		} finally {
			// jsdom has no scrollIntoView of its own to put back.
			delete (Element.prototype as Partial<Element>).scrollIntoView;
		}
	});
});
