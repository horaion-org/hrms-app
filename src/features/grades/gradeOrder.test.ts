import { describe, expect, it } from "vitest";
import {
	gradeFixture,
	gradeLadderFixture,
	memberGradeFixture,
} from "@/features/grades/fixtures";
import {
	activeByRank,
	byRank,
	movedGradeIds,
	newestFirst,
} from "@/features/grades/gradeOrder";

describe("grade order", () => {
	it("lists the ladder lowest rank first", () => {
		const shuffled = [...gradeLadderFixture()].reverse();
		expect(byRank(shuffled).map((grade) => grade.code)).toEqual([
			"SO",
			"SSO",
			"SS",
			"SSS",
			"CSO",
		]);
	});

	it("moves a grade one row up or down and sends every id", () => {
		const ladder = gradeLadderFixture();
		expect(movedGradeIds(ladder, "grade-ss", "up")).toEqual([
			"grade-so",
			"grade-ss",
			"grade-sso",
			"grade-sss",
			"grade-cso",
		]);
		expect(movedGradeIds(ladder, "grade-ss", "down")).toEqual([
			"grade-so",
			"grade-sso",
			"grade-sss",
			"grade-ss",
			"grade-cso",
		]);
	});

	it("cannot move the first grade up, the last down, or a grade not listed", () => {
		const ladder = gradeLadderFixture();
		expect(movedGradeIds(ladder, "grade-so", "up")).toBeNull();
		expect(movedGradeIds(ladder, "grade-cso", "down")).toBeNull();
		expect(movedGradeIds(ladder, "grade-gone", "up")).toBeNull();
	});

	it("offers only the active grades, lowest first", () => {
		const ladder = gradeLadderFixture();
		const retired = gradeFixture({ gradeId: "grade-old", status: "INACTIVE" });
		expect(
			activeByRank([retired, ...ladder].reverse()).map((grade) => grade.gradeId)
		).toEqual(["grade-so", "grade-sso", "grade-ss", "grade-sss", "grade-cso"]);
	});

	it("lists a person's grades latest start first", () => {
		const entries = [
			memberGradeFixture({ id: "first", effectiveFrom: "2026-03-01" }),
			memberGradeFixture({ id: "latest", effectiveFrom: "2026-09-01" }),
		];
		expect(newestFirst(entries).map((entry) => entry.id)).toEqual([
			"latest",
			"first",
		]);
	});
});
