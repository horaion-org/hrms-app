import dayjs from "dayjs";
import i18n from "i18next";
import { describe, expect, it } from "vitest";
import "@/common/i18n";
import { dayOverHeadcountLimitFixture } from "@/features/leave/fixtures";
import {
	daysWithin,
	fullDaysText,
	fullDaysWindow,
} from "@/features/leave/fullDays";

const saturday = dayOverHeadcountLimitFixture({ date: "2027-02-13" });
const sunday = dayOverHeadcountLimitFixture({ date: "2027-02-14" });
const monday = dayOverHeadcountLimitFixture({
	date: "2027-02-15",
	peopleOnLeave: 6,
	maxPeopleOnLeave: 6,
	appliesTo: { kind: "WHOLE_COMPANY", names: [] },
});

describe("fullDaysWindow", () => {
	it.each([
		["2027-01-15", "2026-12-01", "2027-12-01"],
		// Through 29 February 2028: still 366 days.
		["2027-03-31", "2027-02-01", "2028-02-01"],
	])("on %s asks from %s to %s", (today, startDate, endDate) => {
		const window = fullDaysWindow(dayjs(today));
		expect(window).toEqual({ startDate, endDate });
		expect(dayjs(endDate).diff(startDate, "day") + 1).toBe(366);
	});
});

describe("daysWithin", () => {
	it("keeps the days inside the range, both ends included", () => {
		const days = [saturday, sunday, monday];
		expect(
			daysWithin(days, { start: "2027-02-13", end: "2027-02-14" })
		).toEqual([saturday, sunday]);
		expect(
			daysWithin(days, { start: "2027-02-16", end: "2027-02-20" })
		).toEqual([]);
	});
});

describe("fullDaysText", () => {
	const inEnglish = (days: Parameters<typeof fullDaysText>[0]): string =>
		fullDaysText(days, i18n.getFixedT("en"), "en");

	it("says nothing without a full day", () => {
		expect(inEnglish([])).toBe("");
	});

	it("says one limit's days together, by its job title", () => {
		expect(inEnglish([saturday, sunday])).toBe(
			"Full for Bell Attendant (2 of 2): Sat, Feb 13 and Sun, Feb 14."
		);
	});

	it("says another limit's days, or another count's, apart", () => {
		expect(inEnglish([saturday, { ...sunday, peopleOnLeave: 3 }, monday])).toBe(
			"Full for Bell Attendant (2 of 2): Sat, Feb 13. Full for Bell Attendant (3 of 2): Sun, Feb 14. Full (6 of 6): Mon, Feb 15."
		);
	});

	const noLeave = { peopleOnLeave: 0, maxPeopleOnLeave: 0 };

	it("says no leave when the limit is 0, its days together whatever their counts", () => {
		expect(
			inEnglish([
				{ ...saturday, ...noLeave },
				{ ...sunday, ...noLeave, peopleOnLeave: 1 },
				{ ...monday, ...noLeave },
			])
		).toBe(
			"No leave for Bell Attendant: Sat, Feb 13 and Sun, Feb 14. No leave: Mon, Feb 15."
		);
	});

	it("says no leave in Spanish", () => {
		expect(
			fullDaysText(
				[
					{ ...saturday, ...noLeave },
					{ ...monday, ...noLeave },
				],
				i18n.getFixedT("es"),
				"es"
			)
		).toBe(
			"Sin permisos para Bell Attendant: sáb, 13 feb. Sin permisos: lun, 15 feb."
		);
	});

	it("says it in Spanish", () => {
		expect(fullDaysText([saturday], i18n.getFixedT("es"), "es")).toBe(
			"Completo para Bell Attendant (2 de 2): sáb, 13 feb."
		);
	});
});
