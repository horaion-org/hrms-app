import type { TFunction } from "i18next";
import { dateTimeFormatIn } from "@/common/dateTimeFormatIn";
import { daysOf, weeksOf } from "@/common/weeks";
import { portionText, timeRangeText } from "@/features/leave/dayPortion";
import { dayTypeLabel } from "@/features/scheduling/dayTypes";
import { formatTimeRange } from "@/features/scheduling/shifts/formatShift";
import type { SchedulePeriod } from "@/features/scheduling/periods";
import {
	stretchedTimes,
	stretchMinutes,
	stretchSpans,
} from "@/features/scheduling/shifts/shiftStretch";
import {
	hoursFromMinutes,
	paidShiftMinutes,
} from "@/features/scheduling/shifts/shiftHours";
import type { ScheduleAssignment } from "@/features/scheduling/schedules/api";

/*
 * A generated schedule's roster as the roster page shows it: one row per
 * member, one cell per day. Built from `GET …/assignments` without any I/O,
 * so every rule here is unit-tested on plain rows.
 */

/** A worked day: the frozen shift and the job title it is worked as. */
export type RosterShiftCell = {
	kind: "shift";
	assignmentId: string;
	shiftId: string;
	name: string;
	group: string;
	/** The site's code for a shift that staffs a site post (its group); `null` otherwise. */
	site: string | null;
	/** "#RRGGBB", as the frozen shift was coloured. */
	colour: string;
	/**
	 * "HH:mm" the day is worked; an end at or before the start runs past
	 * midnight. The shift's own, widened by an overtime stretch.
	 */
	start: string;
	end: string;
	/**
	 * The minutes an overtime stretch adds before and after the shift (the
	 * API's ADR-0110); absent when the day is worked as its shift is.
	 */
	stretchMinutes?: number;
	/**
	 * The stretch's own times, one per side it is worked on (`stretchSpans`);
	 * absent when the day is worked as its shift is.
	 */
	stretchTimes?: ReadonlyArray<WorkedTime>;
	/** As frozen with the shift. */
	unpaidBreakMinutes: number;
	carriesOvertime: boolean;
	/** The job title's name, as frozen with the shift. */
	role: string;
	/**
	 * When the shift is kept around approved part-day leave, the pieces still
	 * worked (one, or two around a leave in the middle); absent when the whole
	 * shift is worked.
	 */
	workedTimes?: ReadonlyArray<WorkedTime>;
	note?: RosterDayNote;
};

/** A piece of a shift still worked, "HH:mm" to "HH:mm". */
export type WorkedTime = { start: string; end: string };

/** The part of one day a leave takes ("Morning 07:00–11:00"); the duration's name is null for Custom times. */
export type RosterLeavePortion = {
	durationName: string | null;
	startTime: string;
	endTime: string;
};

/** What the leave records add to a day the roster alone cannot say. */
export type RosterDayNote = {
	flag?: NonNullable<ScheduleAssignment["flag"]>;
	leaveRequestId?: string;
	leaveTypeName?: string;
	/** For part-day leave, the part of the day it takes. */
	leavePortion?: RosterLeavePortion;
	/** The shift this day's absence leaves short, by name; absent when none is. */
	uncoveredShiftName?: string;
	/** When only part of that shift is short (a shift kept around part-day leave), the hours that need cover. */
	uncoveredTime?: WorkedTime;
	/** On a worked day, the non-working day type it had before a shift was put on it. */
	dayType?: string;
};

/** Approved leave, named by its leave type when the API names it. */
export type RosterLeaveCell = {
	kind: "leave";
	leaveTypeName?: string;
	/** For part-day leave, which still takes the whole day off the roster this round. */
	leavePortion?: RosterLeavePortion;
	note?: RosterDayNote;
};

/** A non-working day, of the type the API names; null when it names none. */
export type RosterOffCell = {
	kind: "off";
	dayType: string | null;
	note?: RosterDayNote;
};

/** A day without a shift and without a type, such as a part-timer's. */
export type RosterAbsentCell = { kind: "absent"; note?: RosterDayNote };

/** One member's day: a shift, a non-working day, absent, or approved leave. */
export type RosterCell =
	RosterShiftCell | RosterOffCell | RosterAbsentCell | RosterLeaveCell;

/** A day with no shift worked. */
export type RosterDayWithoutShift = Exclude<RosterCell, RosterShiftCell>;

/** One member's week. */
export type RosterRow = {
	/** The membership, or the assignment's own id once the member no longer resolves. */
	key: string;
	membershipId: string | null;
	/** The member's profile, which their starting context is keyed by; absent once they no longer resolve. */
	memberProfileId?: string;
	/** Null once the member, or their membership, is removed. */
	name: string | null;
	/** Their current home job title, which may differ from a shift's role. */
	jobTitle: string | null;
	employeeCode: string | null;
	/** Each day of the period the member has a row for, by ISO date. */
	days: Record<string, RosterCell>;
};

/** One entry of a roster's legend: a non-working day's type, absent, leave, or one of its shifts. */
export type RosterLegendEntry =
	| { kind: "off"; dayType: string | null }
	| { kind: "absent" }
	| { kind: "leave" }
	| { kind: "shift"; shiftId: string; name: string; colour: string };

/** What the roster's stat cards count. */
export type RosterStats = {
	/** Members with at least one shift. */
	staffRostered: number;
	staffTotal: number;
	shifts: number;
	daysOff: number;
	onLeave: number;
};

/** The part of the day a part-day leave takes, when the API names its times; nothing for whole days. */
export const leavePortionOf = ({
	leaveDurationName,
	leaveStartTime,
	leaveEndTime,
}: Pick<
	ScheduleAssignment,
	"leaveDurationName" | "leaveStartTime" | "leaveEndTime"
>): RosterLeavePortion | undefined =>
	leaveStartTime && leaveEndTime
		? {
				durationName: leaveDurationName ?? null,
				startTime: leaveStartTime,
				endTime: leaveEndTime,
			}
		: undefined;

const offCellOf = (assignment: ScheduleAssignment): RosterDayWithoutShift => {
	const { offReason, dayType, leaveTypeName } = assignment;
	if (offReason === "ABSENT") return { kind: "absent" };
	if (offReason !== "LEAVE") return { kind: "off", dayType };
	const leavePortion = leavePortionOf(assignment);
	return {
		kind: "leave",
		...(leaveTypeName ? { leaveTypeName } : {}),
		...(leavePortion ? { leavePortion } : {}),
	};
};

/**
 * On a shift kept around approved part-day leave, the pieces still worked;
 * undefined when the whole shift is worked (an empty list, or none from an
 * older API).
 */
const workedPiecesOf = ({
	workedTimes,
}: Pick<ScheduleAssignment, "workedTimes">):
	ReadonlyArray<WorkedTime> | undefined =>
	workedTimes?.length ? workedTimes : undefined;

/** The day's note, or nothing on a day with nothing to add. */
const noteOf = (assignment: ScheduleAssignment): RosterDayNote | undefined => {
	const {
		flag,
		leaveRequestId,
		leaveTypeName,
		uncoveredShift,
		shift,
		dayType,
	} = assignment;
	// Only a worked day notes its type; a day not worked shows it in its own cell.
	const workedDayType = shift === null ? null : dayType;
	// A shift kept around part-day leave always has a note, so its tile can name the leave.
	if (
		!flag &&
		!uncoveredShift &&
		workedDayType === null &&
		workedPiecesOf(assignment) === undefined
	)
		return undefined;
	const leavePortion = leavePortionOf(assignment);
	return {
		...(flag ? { flag } : {}),
		...(leaveRequestId ? { leaveRequestId } : {}),
		...(leaveTypeName ? { leaveTypeName } : {}),
		...(leavePortion ? { leavePortion } : {}),
		...(uncoveredShift ? { uncoveredShiftName: uncoveredShift.name } : {}),
		...(uncoveredShift && assignment.uncoveredFrom && assignment.uncoveredTo
			? {
					uncoveredTime: {
						start: assignment.uncoveredFrom,
						end: assignment.uncoveredTo,
					},
				}
			: {}),
		...(workedDayType === null ? {} : { dayType: workedDayType }),
	};
};

const cellOf = (assignment: ScheduleAssignment): RosterCell => {
	const note = noteOf(assignment);
	const workedTimes = workedPiecesOf(assignment);
	if (assignment.shift === null) {
		const cell = offCellOf(assignment);
		return note ? { ...cell, note } : cell;
	}
	const times = stretchedTimes(
		{ start: assignment.shift.startTime, end: assignment.shift.endTime },
		assignment.stretch
	);
	const stretch = stretchMinutes(assignment.stretch);
	const stretchTimes = stretchSpans(
		{ start: assignment.shift.startTime, end: assignment.shift.endTime },
		assignment.stretch
	);
	return {
		kind: "shift",
		assignmentId: assignment.assignmentId,
		shiftId: assignment.shift.shiftId,
		name: assignment.shift.name,
		group: assignment.shift.group,
		site: assignment.shift.postId === null ? null : assignment.shift.group,
		colour: assignment.shift.colour,
		start: times.start,
		end: times.end,
		unpaidBreakMinutes: assignment.shift.unpaidBreakMinutes,
		carriesOvertime: assignment.shift.carriesOvertime,
		role: assignment.jobTitle?.name ?? "",
		...(stretch > 0 ? { stretchMinutes: stretch, stretchTimes } : {}),
		...(workedTimes ? { workedTimes } : {}),
		...(note ? { note } : {}),
	};
};

const rowOf = ({ assignmentId, member }: ScheduleAssignment): RosterRow =>
	member === null
		? {
				key: assignmentId,
				membershipId: null,
				name: null,
				jobTitle: null,
				employeeCode: null,
				days: {},
			}
		: {
				key: member.membershipId,
				membershipId: member.membershipId,
				memberProfileId: member.memberProfileId,
				name: member.displayName,
				jobTitle: member.jobTitleName,
				employeeCode: member.employeeCode,
				days: {},
			};

const within = (day: string, period: SchedulePeriod): boolean =>
	day >= period.start && day <= period.end;

/**
 * The roster's rows in the order the API sends them (by display name, then
 * member). A member's days join one row by membership; a row whose member no
 * longer resolves can't be joined and stays on its own, keyed by its
 * assignment. Days outside `period` are dropped.
 */
export const rosterFromAssignments = (
	assignments: ReadonlyArray<ScheduleAssignment>,
	period: SchedulePeriod
): Array<RosterRow> => {
	const rows = new Map<string, RosterRow>();
	for (const assignment of assignments) {
		if (!within(assignment.day, period)) continue;
		const fresh = rowOf(assignment);
		const row = rows.get(fresh.key) ?? fresh;
		row.days[assignment.day] = cellOf(assignment);
		rows.set(row.key, row);
	}
	return [...rows.values()];
};

/**
 * Paid minutes of a day: a shift's (past midnight when it ends at or before
 * its start), or on a shift kept around part-day leave the pieces still
 * worked, with no unpaid break (the API's ADR-0077, Q7); 0 off.
 */
const paidMinutesOf = (cell: RosterCell | undefined): number => {
	if (cell?.kind !== "shift") return 0;
	if (cell.workedTimes)
		return cell.workedTimes.reduce(
			(total, piece) =>
				total +
				paidShiftMinutes({
					startTime: piece.start,
					endTime: piece.end,
					unpaidBreakMinutes: 0,
				}),
			0
		);
	return paidShiftMinutes({
		startTime: cell.start,
		endTime: cell.end,
		unpaidBreakMinutes: cell.unpaidBreakMinutes,
	});
};

/**
 * A shift tile's time: the shift's ("09:00 – 15:00"), or the time still
 * worked around part-day leave ("09:00 – 11:00 · 13:00 – 15:00"). Pure.
 */
export const shiftTimeText = (
	cell: Pick<RosterShiftCell, "start" | "end" | "workedTimes">,
	t: TFunction
): string =>
	(cell.workedTimes ?? [{ start: cell.start, end: cell.end }])
		.map((piece) =>
			formatTimeRange({ startTime: piece.start, endTime: piece.end }, t)
		)
		.join(" · ");

/** Paid hours of a day. */
export const hoursOf = (cell: RosterCell | undefined): number =>
	hoursFromMinutes(paidMinutesOf(cell));

/** Paid hours a row adds up to over `days`: minutes summed first, rounded once, as the export and ledger total them. */
export const hoursInDays = (
	row: RosterRow,
	days: ReadonlyArray<string>
): number =>
	hoursFromMinutes(
		days.reduce((total, day) => total + paidMinutesOf(row.days[day]), 0)
	);

/**
 * Today's ISO date in `timeZone` (the branch's IANA zone), so "this week"
 * follows the schedule rather than the browser.
 */
export const isoDateIn = (timeZone: string, now: Date): string => {
	const parts = dateTimeFormatIn("en-US", timeZone, {
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(now);
	const part = (type: Intl.DateTimeFormatPartTypes): string =>
		parts.find((item) => item.type === type)?.value ?? "";
	return `${part("year")}-${part("month")}-${part("day")}`;
};

/** The seven dates of `week` (a Monday) when it is one of the period's weeks, otherwise of its first week. */
export const weekDays = (
	period: SchedulePeriod,
	week: string
): Array<string> => {
	const weeks = weeksOf(period);
	const shown = weeks.find((item) => item.start === week) ?? weeks[0];
	return shown ? daysOf(shown.start) : [];
};

/** A part-day leave's times: "07:00–11:00", or "22:00–02:00 next day". */
export const leavePortionTimeText = (
	portion: RosterLeavePortion,
	t: TFunction
): string => timeRangeText(portion.startTime, portion.endTime, t);

/**
 * The leave a roster line names: its type, then for part-day leave which
 * part of the day ("Annual leave · Morning 07:00–11:00").
 */
export const leaveLineText = (
	leaveTypeName: string,
	portion: RosterLeavePortion | undefined,
	t: TFunction
): string =>
	portion ? `${leaveTypeName} · ${portionText(portion, t)}` : leaveTypeName;

/**
 * A day with no shift as its tile writes it: the leave type, the day type, or
 * "OFF", "LEAVE", "Absent". Pure.
 */
export const dayWithoutShiftTileText = (
	cell: RosterDayWithoutShift,
	t: TFunction
): string => {
	if (cell.kind === "leave")
		return cell.leaveTypeName ?? t("scheduling.detail.leave");
	if (cell.kind === "off" && cell.dayType !== null)
		return dayTypeLabel(cell.dayType, t);
	return t(`scheduling.detail.${cell.kind}`);
};

/**
 * The same day in plain words, not the tile's capitals, as a screen reader
 * hears it: "Rest day", "Day off", "Absent", "Sick leave". Pure.
 */
export const dayWithoutShiftPlainText = (
	cell: RosterDayWithoutShift,
	t: TFunction
): string => {
	if (cell.kind === "leave") {
		const leave = cell.leaveTypeName ?? t("scheduling.rosterEdit.onLeave");
		return cell.leavePortion
			? t("scheduling.detail.leaveWithTime", {
					leave,
					time: leavePortionTimeText(cell.leavePortion, t),
				})
			: leave;
	}
	if (cell.kind === "absent") return t("scheduling.detail.absent");
	if (cell.dayType === null) return t("scheduling.rosterEdit.dayOff");
	return dayTypeLabel(cell.dayType, t);
};

/**
 * Each non-working day type the rows hold, by code with a day without a type
 * first, so every week keys them in the same order; absent when a row is;
 * leave; then each distinct shift of the rows by group and name.
 */
export const legendOf = (
	rows: ReadonlyArray<RosterRow>
): Array<RosterLegendEntry> => {
	const cells = rows.flatMap((row) => Object.values(row.days));
	const dayTypes = new Set<string | null>();
	const shifts = new Map<string, RosterShiftCell>();
	for (const cell of cells) {
		if (cell.kind === "off") dayTypes.add(cell.dayType);
		if (cell.kind === "shift" && !shifts.has(cell.shiftId))
			shifts.set(cell.shiftId, cell);
	}
	const ordered = [...shifts.values()].sort(
		(a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name)
	);
	// No type reads as "", which sorts before every code.
	const dayTypesByCode = [...dayTypes].sort((a, b) =>
		(a ?? "").localeCompare(b ?? "")
	);
	const absent: Array<RosterLegendEntry> = cells.some(
		(cell) => cell.kind === "absent"
	)
		? [{ kind: "absent" }]
		: [];
	return [
		...dayTypesByCode.map((dayType) => ({ kind: "off" as const, dayType })),
		...absent,
		{ kind: "leave" },
		...ordered.map(({ shiftId, name, colour }) => ({
			kind: "shift" as const,
			shiftId,
			name,
			colour,
		})),
	];
};

/** Counts every cell of the rows. */
export const rosterStats = (rows: ReadonlyArray<RosterRow>): RosterStats => {
	const cells = rows.flatMap((row) => Object.values(row.days));
	const count = (kind: RosterCell["kind"]): number =>
		cells.filter((cell) => cell.kind === kind).length;
	return {
		staffRostered: rows.filter((row) =>
			Object.values(row.days).some((cell) => cell.kind === "shift")
		).length,
		staffTotal: rows.length,
		shifts: count("shift"),
		daysOff: count("off"),
		onLeave: count("leave"),
	};
};
