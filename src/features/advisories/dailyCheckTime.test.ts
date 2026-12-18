import { describe, expect, it } from "vitest";
import { dailyCheckTimeOf } from "@/features/advisories/dailyCheckTime";

/** A December morning in Singapore. */
const NOW = new Date("2026-12-18T01:00:00Z");

/** Intl may put a narrow space before "AM"; read every space as one. */
const plain = (time: string | undefined): string | undefined =>
	time?.replace(/\s/g, " ");

describe("dailyCheckTimeOf", () => {
	it("shows the start on the viewer's clock when they share the zone", () => {
		expect(
			plain(
				dailyCheckTimeOf(
					"06:00",
					"Asia/Singapore",
					"en-US",
					NOW,
					"Asia/Singapore"
				)
			)
		).toBe("6:00 AM");
	});

	it("moves the start to a viewer in another zone", () => {
		// 06:00 in Singapore (UTC+8) is 22:00 the evening before in London (UTC+0 in December).
		expect(
			plain(
				dailyCheckTimeOf(
					"06:00",
					"Asia/Singapore",
					"en-US",
					NOW,
					"Europe/London"
				)
			)
		).toBe("10:00 PM");
	});

	it("keeps a start on a day the backend's clocks change on the right hour", () => {
		// New York moves to UTC-4 on 8 March 2026; 06:00 that day is 10:00 UTC.
		expect(
			plain(
				dailyCheckTimeOf(
					"06:00",
					"America/New_York",
					"en-US",
					new Date("2026-03-08T12:00:00Z"),
					"UTC"
				)
			)
		).toBe("10:00 AM");
	});

	it("formats for the viewer's language", () => {
		expect(
			plain(
				dailyCheckTimeOf("18:30", "Asia/Singapore", "es", NOW, "Asia/Singapore")
			)
		).toBe("18:30");
	});

	it.each([
		["no start", null, "Asia/Singapore"],
		["no zone", "06:00", null],
		["a zone the browser does not know", "06:00", "Mars/Olympus_Mons"],
	])("has no time with %s", (_, from, zone) => {
		expect(dailyCheckTimeOf(from, zone, "en-US", NOW)).toBeUndefined();
	});
});
