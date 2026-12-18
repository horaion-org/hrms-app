import type { GradeSummary } from "@/common/schemas";
import type { Grade, MemberGrade } from "@/features/grades/api";

/** One grade as the API sends it, for tests and stories: the ladder's lowest. */
export const gradeFixture = (overrides: Partial<Grade> = {}): Grade => ({
	gradeId: "grade-so",
	code: "SO",
	name: "Security Officer",
	rank: 1,
	monthsInGradeBelow: 0,
	status: "ACTIVE",
	...overrides,
});

/** A five-grade ladder, lowest rank first: SO, SSO, SS, SSS, CSO. */
export const gradeLadderFixture = (): Array<Grade> => [
	gradeFixture(),
	gradeFixture({
		gradeId: "grade-sso",
		code: "SSO",
		name: "Senior Security Officer",
		rank: 2,
		monthsInGradeBelow: 6,
	}),
	gradeFixture({
		gradeId: "grade-ss",
		code: "SS",
		name: "Security Supervisor",
		rank: 3,
		monthsInGradeBelow: 12,
	}),
	gradeFixture({
		gradeId: "grade-sss",
		code: "SSS",
		name: "Senior Security Supervisor",
		rank: 4,
		monthsInGradeBelow: 18,
	}),
	gradeFixture({
		gradeId: "grade-cso",
		code: "CSO",
		name: "Chief Security Officer",
		rank: 5,
		monthsInGradeBelow: 24,
	}),
];

/** A grade as job titles, skills and a person's grades name it. */
export const gradeSummaryOf = ({
	gradeId,
	code,
	name,
	rank,
}: Grade): GradeSummary => ({ gradeId, code, name, rank });

/** One entry of a person's grades. */
export const memberGradeFixture = (
	overrides: Partial<MemberGrade> = {}
): MemberGrade => ({
	id: "member-grade-1",
	grade: gradeSummaryOf(gradeFixture()),
	effectiveFrom: "2026-03-01",
	...overrides,
});
