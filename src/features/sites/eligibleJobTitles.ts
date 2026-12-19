import type { Grade } from "@/features/grades/api";
import type { JobTitle } from "@/features/organisation/api";

/**
 * The job titles a post's shifts are open to: of the Department's job titles
 * given, the active ones whose grade ranks at or above the post's minimum,
 * or every active one when the post has no minimum. A title without a grade
 * meets no minimum. A minimum missing from `grades` is met by no title, so
 * the API refuses the shift rather than open it to everyone.
 */
export const eligibleJobTitleIds = (
	jobTitles: ReadonlyArray<Pick<JobTitle, "jobTitleId" | "status" | "grade">>,
	grades: ReadonlyArray<Pick<Grade, "gradeId" | "rank">>,
	minimumGradeId: string | null
): Array<string> => {
	const active = jobTitles.filter((title) => title.status === "ACTIVE");
	if (minimumGradeId === null) return active.map((title) => title.jobTitleId);
	const minimumRank =
		grades.find((grade) => grade.gradeId === minimumGradeId)?.rank ??
		Number.POSITIVE_INFINITY;
	return active
		.filter((title) => (title.grade?.rank ?? 0) >= minimumRank)
		.map((title) => title.jobTitleId);
};
