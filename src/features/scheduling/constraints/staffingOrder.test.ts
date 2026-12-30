import { describe, expect, it } from "vitest";
import type { DepartmentConstraint } from "@/features/scheduling/constraints/api";
import {
	CONSTRAINT_TYPE_OPTIONS,
	constraintFixture,
} from "@/features/scheduling/constraints/fixtures";
import {
	departmentsToOrder,
	fillPlaceOf,
	inChosenOrder,
	movedOnePlace,
	orderingDepartmentOf,
	staffingOrderOf,
} from "@/features/scheduling/constraints/staffingOrder";
import type { DepartmentChoice } from "@/features/workspace/unitChoices";

/** A staffing Must of Front Office (d-1), unless `overrides` say otherwise. */
const rule = (
	name: string,
	overrides: Partial<DepartmentConstraint> = {}
): DepartmentConstraint =>
	constraintFixture({
		constraintId: name,
		name,
		type: "SHIFT_STAFFING",
		values: [],
		...overrides,
	});

const orderOf = (constraints: Array<DepartmentConstraint>): Array<string> =>
	staffingOrderOf(constraints, CONSTRAINT_TYPE_OPTIONS, "d-1").map(
		(constraint) => constraint.name
	);

describe("staffingOrderOf", () => {
	it("given_everyKindOfConstraint_when_listed_then_onlyTheDepartmentsMustsOfRankedTypesInactiveIncluded", () => {
		expect(
			orderOf([
				rule("Closing", { status: "INACTIVE" }),
				rule("Elsewhere", { departmentId: "d-2" }),
				rule("If possible", { requirement: "SHOULD" }),
				rule("Opening", { type: "SHIFT_STAFFING_WITH_STAND_INS" }),
				rule("Rest", { type: "REST_BETWEEN_SHIFTS" }),
			])
		).toEqual(["Closing", "Opening"]);
	});

	it("given_noOrderSaved_when_listed_then_byName", () => {
		expect(orderOf([rule("Weekday"), rule("Closing")])).toEqual([
			"Closing",
			"Weekday",
		]);
	});

	it("given_aSavedOrder_when_listed_then_byRankThenTheUnranked", () => {
		expect(
			orderOf([
				rule("Added"),
				rule("Closing", { staffingRank: 2 }),
				rule("Weekday", { staffingRank: 1 }),
			])
		).toEqual(["Weekday", "Closing", "Added"]);
	});
});

describe("departmentsToOrder", () => {
	it("given_severalDepartments_when_asked_then_onlyThoseWithTwoOrMoreInTheirOrder", () => {
		expect(
			departmentsToOrder(
				[
					rule("Closing"),
					rule("Opening"),
					rule("Bar", { departmentId: "d-2" }),
					rule("Bar if possible", {
						departmentId: "d-2",
						requirement: "SHOULD",
					}),
					rule("Lobby", { departmentId: "d-3" }),
					rule("Lobby weekend", { departmentId: "d-3" }),
				],
				CONSTRAINT_TYPE_OPTIONS
			)
		).toEqual(["d-1", "d-3"]);
	});

	it("given_onlyCompanyConstraints_when_asked_then_none", () => {
		expect(
			departmentsToOrder(
				[
					rule("Closing", { departmentId: null }),
					rule("Opening", { departmentId: null }),
				],
				CONSTRAINT_TYPE_OPTIONS
			)
		).toEqual([]);
	});
});

describe("fillPlaceOf", () => {
	it("given_aGapInTheRanks_when_placed_then_countsWithoutIt", () => {
		const first = rule("Opening", { staffingRank: 1 });
		const third = rule("Weekday", { staffingRank: 3 });

		expect(fillPlaceOf(first, [third, first])).toBe(1);
		expect(fillPlaceOf(third, [third, first])).toBe(2);
	});

	it("given_anotherDepartmentsOrder_when_placed_then_itIsNotCounted", () => {
		const second = rule("Weekday", { staffingRank: 2 });
		const elsewhere = rule("Bar", { departmentId: "d-2", staffingRank: 1 });

		expect(fillPlaceOf(second, [elsewhere, second])).toBe(1);
	});

	it("given_anUnrankedConstraint_when_placed_then_none", () => {
		const unranked = rule("Opening");

		expect(fillPlaceOf(unranked, [unranked])).toBeUndefined();
	});
});

describe("movedOnePlace", () => {
	const ids = ["a", "b", "c"];

	it("given_anIdInTheMiddle_when_moved_then_swapsWithItsNeighbour", () => {
		expect(movedOnePlace(ids, "b", "up")).toEqual(["b", "a", "c"]);
		expect(movedOnePlace(ids, "b", "down")).toEqual(["a", "c", "b"]);
	});

	it("given_anEndOrAnUnknownId_when_moved_then_null", () => {
		expect(movedOnePlace(ids, "a", "up")).toBeNull();
		expect(movedOnePlace(ids, "c", "down")).toBeNull();
		expect(movedOnePlace(ids, "gone", "up")).toBeNull();
		expect(movedOnePlace(ids, "gone", "down")).toBeNull();
	});
});

describe("inChosenOrder", () => {
	it("given_oneAddedAndOneDeletedSinceChoosing_when_ordered_then_theAddedIsLastAndTheDeletedGone", () => {
		const ordered = inChosenOrder(
			[rule("Added"), rule("Closing"), rule("Weekday")],
			["Weekday", "Deleted", "Closing"]
		);

		expect(ordered.map((constraint) => constraint.name)).toEqual([
			"Weekday",
			"Closing",
			"Added",
		]);
	});
});

describe("orderingDepartmentOf", () => {
	const department = (departmentId: string): DepartmentChoice => ({
		departmentId,
		name: departmentId,
		branchId: "b-1",
		branchName: "Orchard",
		country: "SG",
		status: "ACTIVE",
	});
	const kitchen = department("d-1");
	const bar = department("d-2");

	it("given_oneChosen_when_asked_then_thatOne", () => {
		expect(
			orderingDepartmentOf({ department: bar, departments: [kitchen, bar] })
		).toBe(bar);
	});

	it("given_noneChosen_when_asked_then_theOnlyOneInReachAndNoneOfSeveral", () => {
		expect(
			orderingDepartmentOf({ department: undefined, departments: [kitchen] })
		).toBe(kitchen);
		expect(
			orderingDepartmentOf({
				department: undefined,
				departments: [kitchen, bar],
			})
		).toBeUndefined();
	});
});
