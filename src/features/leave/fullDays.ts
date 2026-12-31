import type { Dayjs } from "dayjs";
import type { TFunction } from "i18next";
import { ISO_DATE_FORMAT } from "@/common/isoDate";
import type { DateRange } from "@/components/forms/Calendar";
import { shortDay } from "@/features/leave/dates";
import type { FullDay } from "@/features/leave/leaveHeadcountLimitDays";

/*
 * Full days: days on which as many people as a leave headcount limit allows
 * already have approved leave.
 */

/** The most days the API answers for in one read, the end included. */
const MAX_DAYS_READ = 366;

/**
 * The days the apply form asks about at once, so paging the calendar asks
 * nothing more: from the first of last month, as far as one read reaches.
 */
export const fullDaysWindow = (
	today: Dayjs
): { startDate: string; endDate: string } => {
	const start = today.subtract(1, "month").startOf("month");
	return {
		startDate: start.format(ISO_DATE_FORMAT),
		endDate: start.add(MAX_DAYS_READ - 1, "day").format(ISO_DATE_FORMAT),
	};
};

/** The days that fall within a range, its ends included. */
export const daysWithin = <T extends FullDay>(
	days: ReadonlyArray<T>,
	range: DateRange
): Array<T> =>
	days.filter((day) => day.date >= range.start && day.date <= range.end);

/** Full days of the same limit with the same count, said together. */
type FullDayGroup = Omit<FullDay, "date"> & { dates: Array<string> };

const fullDayGroups = (days: ReadonlyArray<FullDay>): Array<FullDayGroup> => {
	const groups = new Map<string, FullDayGroup>();
	for (const { date, ...limit } of days) {
		const key = JSON.stringify([
			limit.appliesTo.kind,
			limit.appliesTo.names,
			limit.peopleOnLeave,
			limit.maxPeopleOnLeave,
		]);
		const group = groups.get(key) ?? { ...limit, dates: [] };
		group.dates.push(date);
		groups.set(key, group);
	}
	return [...groups.values()];
};

/** The full days in words: "Full for Bell Attendant (2 of 2): Sat, 13 Feb and Sun, 14 Feb." */
export const fullDaysText = (
	days: ReadonlyArray<FullDay>,
	t: TFunction,
	language: string
): string =>
	fullDayGroups(days)
		.map(({ appliesTo, peopleOnLeave, maxPeopleOnLeave, dates }) =>
			t(
				appliesTo.names.length > 0
					? "leave.fullDays.forSome"
					: "leave.fullDays.forEveryone",
				{
					who: appliesTo.names.join(", "),
					people: peopleOnLeave,
					max: maxPeopleOnLeave,
					days: new Intl.ListFormat(language).format(
						dates.map((date) => shortDay(date, language))
					),
				}
			)
		)
		.join(" ");
