/*
 * When the daily check starts, as the viewer reads it. The API sends the
 * start on the backend's clock ("06:00" in "Asia/Singapore"); the page shows
 * that moment on the viewer's own clock, in their language. Never a time of
 * its own: without both fields the line says only "Checked daily".
 */

const MILLISECONDS_PER_MINUTE = 60_000;

/** A wall clock reading, as the zone shows an instant. */
type WallClock = {
	year: number;
	month: number;
	day: number;
	hour: number;
	minute: number;
};

/** What a zone's clock shows at an instant. Throws a RangeError for a zone the browser does not know. */
const wallClockIn = (zone: string, instant: number): WallClock => {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: zone,
		hourCycle: "h23",
		year: "numeric",
		month: "numeric",
		day: "numeric",
		hour: "numeric",
		minute: "numeric",
	}).formatToParts(instant);
	const part = (type: Intl.DateTimeFormatPartTypes): number =>
		Number(parts.find((each) => each.type === type)?.value);
	return {
		year: part("year"),
		month: part("month"),
		day: part("day"),
		hour: part("hour"),
		minute: part("minute"),
	};
};

/** A wall clock reading as if it were UTC, in milliseconds. */
const asIfUtc = (clock: WallClock): number =>
	Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute);

/** How far a zone's clock is ahead of UTC at an instant, in milliseconds. */
const offsetOf = (zone: string, instant: number): number => {
	const toTheMinute =
		Math.floor(instant / MILLISECONDS_PER_MINUTE) * MILLISECONDS_PER_MINUTE;
	return asIfUtc(wallClockIn(zone, toTheMinute)) - toTheMinute;
};

/**
 * The instant today's check starts: `from` on `zone`'s clock, on the day it
 * is there now. The offset is read twice, so a start on a day the zone's
 * clocks change still lands on the right hour.
 */
const startOf = (from: string, zone: string, now: Date): number => {
	const [hour = 0, minute = 0] = from.split(":").map(Number);
	const wanted = asIfUtc({
		...wallClockIn(zone, now.getTime()),
		hour,
		minute,
	});
	const first = wanted - offsetOf(zone, wanted);
	return wanted - offsetOf(zone, first);
};

/**
 * The time the daily check starts on the viewer's clock, e.g. "6:00 am", or
 * undefined when the API sends no start or no zone, or a zone the browser
 * does not know. `viewerZone` is the viewer's own zone when left out.
 */
export const dailyCheckTimeOf = (
	from: string | null,
	zone: string | null,
	language: string,
	now: Date,
	viewerZone?: string
): string | undefined => {
	if (from === null || zone === null) return undefined;
	try {
		return new Intl.DateTimeFormat(language, {
			hour: "numeric",
			minute: "2-digit",
			timeZone: viewerZone,
		}).format(startOf(from, zone, now));
	} catch {
		return undefined;
	}
};
