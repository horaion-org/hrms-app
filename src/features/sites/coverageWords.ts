import type { PostCoverage, SiteCoverage } from "@/features/sites/api";

/*
 * How the posts table and tiles put the coverage read, pure. The API counts
 * required, filled and open; nothing here decides a rule.
 */

const MINUTES_IN_AN_HOUR = 60;

/** A post's staffing over the range, as its Badge says it. */
export type PostStaffing =
	| { kind: "staffed" }
	| { kind: "open"; count: number }
	| { kind: "notRostered"; days: number };

/**
 * Staffed when nothing is open; Not rostered when some days have no roster
 * yet (those days count as open, and the counts cannot tell them apart from
 * gaps on rostered days); otherwise the open shifts.
 */
export const postStaffing = (post: PostCoverage): PostStaffing => {
	if (post.open === 0) return { kind: "staffed" };
	if (post.daysWithoutRoster > 0)
		return { kind: "notRostered", days: post.daysWithoutRoster };
	return { kind: "open", count: post.open };
};

/** Every post's coverage by post id. */
export const coverageByPostOf = (
	coverage: SiteCoverage | undefined
): Record<string, PostCoverage> =>
	Object.fromEntries(
		(coverage?.sites ?? []).flatMap((site) =>
			site.posts.map((post) => [post.postId, post])
		)
	);

/** The open shifts of every post read, summed. */
export const openShiftsTotal = (coverage: SiteCoverage | undefined): number =>
	(coverage?.sites ?? []).reduce(
		(total, site) =>
			total + site.posts.reduce((sum, post) => sum + post.open, 0),
		0
	);

/** Rostered minutes as whole hours, rounded. */
export const rosteredHours = (minutes: number): number =>
	Math.round(minutes / MINUTES_IN_AN_HOUR);
