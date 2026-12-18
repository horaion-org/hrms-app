import { describe, expect, it } from "vitest";
import { gradeLadderFixture } from "@/features/grades/fixtures";
import { byRank, movedGradeIds } from "@/features/grades/gradeOrder";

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
});
