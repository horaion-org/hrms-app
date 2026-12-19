import type { TFunction } from "i18next";
import { MINUTES_PER_DAY, minutesOfDay } from "@/common/timeOfDay";
import type { Post } from "@/features/sites/api";
import type { ShiftSlot } from "@/features/sites/shiftPresets";
import {
	WEEKDAYS,
	type DepartmentShift,
	type Weekday,
} from "@/features/scheduling/shifts/api";
import {
	shiftHours,
	shiftMinutes,
} from "@/features/scheduling/shifts/shiftHours";

/*
 * What a post's shifts cover, in a few characters for the posts table, and
 * how many officers the posts need a day, for the page's tiles.
 */

type CoverageShift = Pick<DepartmentShift, "startTime" | "endTime" | "days">;

const key = "organisation.sites.coverage";

const daysOf = (shifts: ReadonlyArray<CoverageShift>): Array<Weekday> =>
	WEEKDAYS.filter((day) => shifts.some((shift) => shift.days.includes(day)));

/** "Mon–Sat" for days in a row, otherwise each day: "Mon, Wed and Fri". */
const daysText = (days: ReadonlyArray<Weekday>, t: TFunction): string => {
	const first = WEEKDAYS.indexOf(days[0] ?? "MON");
	const inARow = days.every((day, index) => WEEKDAYS[first + index] === day);
	return inARow && days.length > 2
		? t(`${key}.dayRange`, {
				first: t(`scheduling.days.${days[0] ?? "MON"}`),
				last: t(`scheduling.days.${days[days.length - 1] ?? "MON"}`),
			})
		: t("scheduling.constraints.list", {
				items: days.map((day) => t(`scheduling.days.${day}`)),
			});
};

/** From the earliest start to the end of the latest-starting shift: "07:00–23:00". */
const spanText = (
	shifts: ReadonlyArray<CoverageShift>,
	t: TFunction
): string => {
	const byStart = [...shifts].sort(
		(a, b) => minutesOfDay(a.startTime) - minutesOfDay(b.startTime)
	);
	return t(`${key}.span`, {
		start: byStart[0]?.startTime,
		end: byStart[byStart.length - 1]?.endTime,
	});
};

/** "24/7 · 12h D/N", "07:00–23:00 · 8h", "Mon–Sat · 08:00–20:00", or "—" without shifts. */
export const coverageText = (
	shifts: ReadonlyArray<CoverageShift>,
	t: TFunction
): string => {
	const first = shifts[0];
	if (first === undefined) return t(`${key}.none`);
	const days = daysOf(shifts);
	if (days.length < WEEKDAYS.length)
		return t(`${key}.joined`, {
			first: daysText(days, t),
			second: spanText(shifts, t),
		});
	const everyDay = shifts.every(
		(shift) => shift.days.length === WEEKDAYS.length
	);
	const minutes = shifts.reduce((sum, shift) => sum + shiftMinutes(shift), 0);
	const allDay = everyDay && minutes >= MINUTES_PER_DAY;
	const hours = shiftHours(first);
	const sameLength = shifts.every((shift) => shiftHours(shift) === hours);
	const span = allDay ? t(`${key}.allWeek`) : spanText(shifts, t);
	if (!sameLength) return span;
	const length =
		allDay && shifts.length === 2
			? t(`${key}.dayNight`, { hours })
			: t(`${key}.hours`, { hours });
	return t(`${key}.joined`, { first: span, second: length });
};

/** What a preset's shifts would cover, as `coverageText` words it. */
export const presetCoverage = (
	slots: ReadonlyArray<ShiftSlot>,
	t: TFunction
): string =>
	coverageText(
		slots.map((slot) => ({
			startTime: slot.start,
			endTime: slot.end,
			days: [...slot.days],
		})),
		t
	);

/** The most of these shifts that run on any one day of the week. */
const shiftsOnBusiestDay = (shifts: ReadonlyArray<CoverageShift>): number =>
	Math.max(
		0,
		...WEEKDAYS.map(
			(day) => shifts.filter((shift) => shift.days.includes(day)).length
		)
	);

/**
 * Officers the active posts need a day: each post's officers per shift times
 * the shifts it runs on its busiest day. `shiftsByPost` is keyed by post id.
 */
export const officersPerDay = (
	posts: ReadonlyArray<Pick<Post, "postId" | "officersPerShift" | "status">>,
	shiftsByPost: Readonly<Record<string, ReadonlyArray<CoverageShift>>>
): number =>
	posts
		.filter((post) => post.status === "ACTIVE")
		.reduce(
			(sum, post) =>
				sum +
				post.officersPerShift *
					shiftsOnBusiestDay(shiftsByPost[post.postId] ?? []),
			0
		);

/** Live shifts by the post they staff; shifts of no post are left out. */
export const shiftsByPostOf = (
	shifts: ReadonlyArray<DepartmentShift>
): Record<string, Array<DepartmentShift>> => {
	const byPost: Record<string, Array<DepartmentShift>> = {};
	for (const shift of shifts)
		if (shift.postId !== null) (byPost[shift.postId] ??= []).push(shift);
	return byPost;
};
