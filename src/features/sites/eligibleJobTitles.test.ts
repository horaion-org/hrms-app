import { describe, expect, it } from "vitest";
import { gradeLadderFixture, gradeSummaryOf } from "@/features/grades/fixtures";
import { eligibleJobTitleIds } from "@/features/sites/eligibleJobTitles";

const ladder = gradeLadderFixture();
const [so, sso, ss] = ladder.map(gradeSummaryOf);

const jobTitles = [
	{ jobTitleId: "jt-officer", status: "ACTIVE" as const, grade: so ?? null },
	{ jobTitleId: "jt-senior", status: "ACTIVE" as const, grade: sso ?? null },
	{ jobTitleId: "jt-supervisor", status: "ACTIVE" as const, grade: ss ?? null },
	{ jobTitleId: "jt-retired", status: "INACTIVE" as const, grade: ss ?? null },
	{ jobTitleId: "jt-ungraded", status: "ACTIVE" as const, grade: null },
];

describe("job titles a post's shifts are open to", () => {
	it("takes every active title when the post has no minimum", () => {
		expect(eligibleJobTitleIds(jobTitles, ladder, null)).toEqual([
			"jt-officer",
			"jt-senior",
			"jt-supervisor",
			"jt-ungraded",
		]);
	});

	it("takes the active titles graded at or above the minimum", () => {
		expect(eligibleJobTitleIds(jobTitles, ladder, "grade-sso")).toEqual([
			"jt-senior",
			"jt-supervisor",
		]);
	});

	it("takes none for a minimum it cannot find", () => {
		expect(eligibleJobTitleIds(jobTitles, ladder, "grade-gone")).toEqual([]);
	});
});
