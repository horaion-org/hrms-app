import { describe, expect, it } from "vitest";
import {
	parseSchedulingSearch,
	SCHEDULING_KEYS,
	SCHEDULING_VIEW_KEYS,
	SCHEDULING_VIEWS,
	schedulingViewOf,
	schedulingViewsOf,
} from "@/features/scheduling/schedulingSearch";
import type { PermissionKey } from "@/features/workspace/permissionKeys";

/** A person holding exactly these keys somewhere. */
const holding =
	(...held: Array<PermissionKey>) =>
	(keys: ReadonlyArray<PermissionKey>): boolean =>
		keys.some((key) => held.includes(key));

describe("parseSchedulingSearch", () => {
	it("given_theConstraintsView_when_parsed_then_keepsIt", () => {
		expect(parseSchedulingSearch({ view: "constraints" })).toEqual({
			view: "constraints",
		});
	});

	it("given_everyPart_when_parsed_then_keepsThem", () => {
		expect(
			parseSchedulingSearch({
				view: "shifts",
				branch: "b-1",
				department: "d-1",
			})
		).toEqual({ view: "shifts", branch: "b-1", department: "d-1" });
	});

	it("given_theSchedulesView_when_parsed_then_leavesItOutAsTheDefault", () => {
		expect(parseSchedulingSearch({ view: "schedules" })).toEqual({});
		expect(parseSchedulingSearch({})).toEqual({});
	});

	it("given_unknownOrMalformedParts_when_parsed_then_dropsThem", () => {
		expect(
			parseSchedulingSearch({ view: "roster", branch: "", page: 2 })
		).toEqual({});
	});

	it("given_theWayBackToANewDraft_when_parsed_then_keepsItsWeek", () => {
		expect(
			parseSchedulingSearch({
				view: "shifts",
				department: "d-1",
				next: "create",
				week: "2026-11-16",
			})
		).toEqual({
			view: "shifts",
			department: "d-1",
			next: "create",
			week: "2026-11-16",
		});
	});

	it("given_theWayBackToANewMonth_when_parsed_then_keepsItsMonth", () => {
		expect(
			parseSchedulingSearch({
				next: "create",
				department: "d-1",
				month: "2026-12",
			})
		).toEqual({ department: "d-1", next: "create", month: "2026-12" });
	});

	it("given_theWayBackToASavedDraft_when_parsed_then_keepsItsId", () => {
		expect(parseSchedulingSearch({ next: "draft", scheduleId: "s-1" })).toEqual(
			{ next: "draft", scheduleId: "s-1" }
		);
	});

	it("given_aDraftWithoutItsId_when_parsed_then_dropsNext", () => {
		expect(parseSchedulingSearch({ next: "draft" })).toEqual({});
	});

	it("given_malformedWayBackParts_when_parsed_then_dropsThem", () => {
		expect(
			parseSchedulingSearch({
				next: "later",
				week: "16 Nov",
				month: "2026-13",
				scheduleId: "",
			})
		).toEqual({});
	});

	describe("a rule or shift named by an advisory's link", () => {
		const ID = "5d11a350-0928-4eab-8367-845c063bab2f";

		it("given_aRuleOnConstraints_when_parsed_then_keepsIt", () => {
			expect(
				parseSchedulingSearch({
					view: "constraints",
					department: "d-1",
					rule: ID,
				})
			).toEqual({ view: "constraints", department: "d-1", rule: ID });
		});

		it("given_aShiftOnShifts_when_parsed_then_keepsIt", () => {
			expect(
				parseSchedulingSearch({ view: "shifts", department: "d-1", shift: ID })
			).toEqual({ view: "shifts", department: "d-1", shift: ID });
		});

		it("given_aValueThatIsNotAUuid_when_parsed_then_dropsIt", () => {
			expect(
				parseSchedulingSearch({ view: "constraints", rule: "most-hours" })
			).toEqual({ view: "constraints" });
			expect(parseSchedulingSearch({ view: "shifts", shift: "s-1" })).toEqual({
				view: "shifts",
			});
			// Named as undefined, so it replaces the raw value the root route keeps.
			expect(
				parseSchedulingSearch({ view: "shifts", shift: "s-1" })
			).toHaveProperty("shift", undefined);
		});

		it("given_anotherTab_when_parsed_then_dropsIt", () => {
			expect(parseSchedulingSearch({ view: "shifts", rule: ID })).toEqual({
				view: "shifts",
			});
			expect(parseSchedulingSearch({ shift: ID })).toEqual({});
		});
	});
});

describe("schedulingViewsOf", () => {
	it.each<[string, Array<PermissionKey>, Array<string>]>([
		[
			"every key",
			["schedule:read", "shift:read", "constraint:read"],
			["schedules", "shifts", "constraints"],
		],
		[
			"schedule:read and shift:read",
			["schedule:read", "shift:read"],
			["schedules", "shifts"],
		],
		[
			"schedule:read and constraint:read",
			["schedule:read", "constraint:read"],
			["schedules", "constraints"],
		],
		[
			"shift:read and constraint:read",
			["shift:read", "constraint:read"],
			["shifts", "constraints"],
		],
		["schedule:read only", ["schedule:read"], ["schedules"]],
		["shift:read only", ["shift:read"], ["shifts"]],
		["constraint:read only", ["constraint:read"], ["constraints"]],
		["none of them", ["leave_request:read"], []],
	])(
		"given_%s_when_listed_then_offersThoseViewsInOrder",
		(_held, keys, views) => {
			expect(schedulingViewsOf(holding(...keys))).toEqual(views);
		}
	);
});

describe("schedulingViewOf", () => {
	it("given_anOfferedView_when_requested_then_showsIt", () => {
		expect(schedulingViewOf("shifts", ["schedules", "shifts"])).toBe("shifts");
	});

	it("given_anUnofferedOrNoView_when_requested_then_fallsBackToTheFirst", () => {
		expect(schedulingViewOf("schedules", ["shifts"])).toBe("shifts");
		expect(schedulingViewOf(undefined, ["schedules", "shifts"])).toBe(
			"schedules"
		);
		expect(schedulingViewOf("shifts", [])).toBeUndefined();
	});
});

describe("SCHEDULING_KEYS", () => {
	it("given_theViews_when_read_then_isEveryViewsReadKeys", () => {
		expect(SCHEDULING_KEYS).toEqual(
			SCHEDULING_VIEWS.flatMap((view) => SCHEDULING_VIEW_KEYS[view])
		);
		expect(SCHEDULING_KEYS).toEqual([
			"schedule:read",
			"shift:read",
			"constraint:read",
		]);
	});
});
