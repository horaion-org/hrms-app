import type { Grade, MemberGrade } from "@/features/grades/api";

/** The ladder lowest rank first, as it is shown and sent. */
export const byRank = (grades: ReadonlyArray<Grade>): Array<Grade> =>
	[...grades].sort((first, second) => first.rank - second.rank);

/** The active grades, lowest rank first: what a job title or a skill may be given. */
export const activeByRank = (grades: ReadonlyArray<Grade>): Array<Grade> =>
	byRank(grades).filter((grade) => grade.status === "ACTIVE");

/** Every grade's id, lowest first, with one grade moved a place up or down; `null` when it cannot move. */
export const movedGradeIds = (
	grades: ReadonlyArray<Grade>,
	gradeId: string,
	direction: "up" | "down"
): Array<string> | null => {
	const ids = byRank(grades).map((grade) => grade.gradeId);
	const from = ids.indexOf(gradeId);
	// As the list shows it, lowest first: "up" is one row earlier, a rank lower.
	const to = direction === "up" ? from - 1 : from + 1;
	if (from < 0 || to < 0 || to >= ids.length) return null;
	ids.splice(to, 0, ...ids.splice(from, 1));
	return ids;
};

/** A person's grades, the latest start first, as their history is shown. */
export const newestFirst = (
	entries: ReadonlyArray<MemberGrade>
): Array<MemberGrade> =>
	[...entries].sort((first, second) =>
		second.effectiveFrom.localeCompare(first.effectiveFrom)
	);
