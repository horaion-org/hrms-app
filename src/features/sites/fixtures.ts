import type {
	Post,
	PostCoverage,
	Site,
	SiteAssignment,
	SiteCoverage,
	SiteOfficer,
	SiteSummary,
} from "@/features/sites/api";

/*
 * API-shaped sites and posts for tests and stories; never sent anywhere.
 * Every site is in branch b-1; every post is staffed by department d-1.
 */

/** One site as the API sends it; Marina Bay Tower unless overridden. */
export const siteFixture = (overrides: Partial<Site> = {}): Site => ({
	siteId: "site-mbt",
	branchId: "b-1",
	code: "MBT",
	name: "Marina Bay Tower",
	siteType: "Commercial",
	status: "ACTIVE",
	contractEnd: "2027-12-31",
	postCount: 2,
	clientName: "Marina Bay Holdings",
	address: "1 Marina Boulevard",
	contractStart: "2026-01-01",
	contractedHoursPerMonth: 2190,
	clientContactName: "Daniel Tan",
	siteSupervisorMembershipId: "m-1",
	requirements: "Two officers at the lobby at all times.",
	officersPerShiftTotal: 3,
	approvedOfficersOnly: false,
	...overrides,
});

/** A site as the list names it. */
export const siteSummaryOf = ({
	siteId,
	branchId,
	code,
	name,
	siteType,
	status,
	contractEnd,
	postCount,
}: Site): SiteSummary => ({
	siteId,
	branchId,
	code,
	name,
	siteType,
	status,
	contractEnd,
	postCount,
});

/** Three sites: MBT and CBP active, JDC inactive; only approved officers work at CBP. */
export const sitesFixture = (): Array<Site> => [
	siteFixture(),
	siteFixture({
		siteId: "site-cbp",
		code: "CBP",
		name: "Changi Business Park",
		siteType: "Industrial",
		postCount: 2,
		officersPerShiftTotal: 2,
		approvedOfficersOnly: true,
	}),
	siteFixture({
		siteId: "site-jdc",
		code: "JDC",
		name: "Jurong Data Centre",
		siteType: "Data centre",
		status: "INACTIVE",
		postCount: 0,
		officersPerShiftTotal: 0,
	}),
];

/** One post as the API sends it; MBT's lobby post unless overridden. */
export const postFixture = (overrides: Partial<Post> = {}): Post => ({
	postId: "post-mbt-p01",
	siteId: "site-mbt",
	departmentId: "d-1",
	code: "MBT-P01",
	name: "Lobby",
	postType: "Static",
	officersPerShift: 2,
	minimumGrade: null,
	requiredSkills: [],
	status: "ACTIVE",
	...overrides,
});

/**
 * Four posts: MBT's lobby and control room, both run 24/7 day and night,
 * and CBP's gate and patrol. The control room needs SSO and CCTV.
 */
export const postsFixture = (): Array<Post> => [
	postFixture(),
	postFixture({
		postId: "post-mbt-p02",
		code: "MBT-P02",
		name: "Control room",
		postType: "Control room",
		officersPerShift: 1,
		minimumGrade: {
			gradeId: "grade-sso",
			code: "SSO",
			name: "Senior Security Officer",
			rank: 2,
		},
		requiredSkills: [{ skillId: "skill-cctv", name: "CCTV operation" }],
	}),
	postFixture({
		postId: "post-cbp-p01",
		siteId: "site-cbp",
		code: "CBP-P01",
		name: "Main gate",
		officersPerShift: 1,
	}),
	postFixture({
		postId: "post-cbp-p02",
		siteId: "site-cbp",
		code: "CBP-P02",
		name: "Perimeter",
		postType: "Patrol",
		officersPerShift: 1,
	}),
];

/** A person's assigned site: MBT. */
export const siteAssignmentFixture = (
	overrides: Partial<SiteAssignment> = {}
): SiteAssignment => ({
	membershipId: "m-1",
	siteId: "site-mbt",
	siteCode: "MBT",
	siteName: "Marina Bay Tower",
	...overrides,
});

/** One entry of a site's officers list; Aisha Rahman, approved, unless overridden. */
export const siteOfficerFixture = (
	overrides: Partial<SiteOfficer> = {}
): SiteOfficer => ({
	membershipId: "m-1",
	displayName: "Aisha Rahman",
	status: "APPROVED",
	decidedOn: "2026-11-02",
	note: "Inducted by the client",
	...overrides,
});

/** CBP's two entries: Aisha Rahman approved, Ben Lim not to be deployed. */
export const siteOfficersFixture = (): Array<SiteOfficer> => [
	siteOfficerFixture(),
	siteOfficerFixture({
		membershipId: "m-2",
		displayName: "Ben Lim",
		status: "NOT_TO_BE_DEPLOYED",
		decidedOn: "2026-12-01",
		note: "Client asked for removal",
	}),
];

/** One post's staffing over the range; MBT's lobby, fully staffed, unless overridden. */
export const postCoverageFixture = (
	overrides: Partial<PostCoverage> = {}
): PostCoverage => ({
	postId: "post-mbt-p01",
	required: 28,
	filled: 28,
	open: 0,
	daysWithoutRoster: 0,
	...overrides,
});

/**
 * The next 7 days of MBT and CBP: MBT's lobby staffed and control room 2
 * open; CBP's gate open only for 7 days without a roster, its perimeter
 * staffed. MBT rostered 1,250 h of its 2,190, CBP 0 h without contract hours.
 */
export const siteCoverageFixture = (): SiteCoverage => ({
	from: "2026-12-19",
	to: "2026-12-25",
	sites: [
		{
			siteId: "site-mbt",
			contractedHoursPerMonth: 2190,
			rosteredMinutes: 75_000,
			posts: [
				postCoverageFixture(),
				postCoverageFixture({
					postId: "post-mbt-p02",
					required: 14,
					filled: 12,
					open: 2,
				}),
			],
		},
		{
			siteId: "site-cbp",
			contractedHoursPerMonth: null,
			rosteredMinutes: 0,
			posts: [
				postCoverageFixture({
					postId: "post-cbp-p01",
					required: 14,
					filled: 0,
					open: 14,
					daysWithoutRoster: 7,
				}),
				postCoverageFixture({
					postId: "post-cbp-p02",
					required: 14,
					filled: 14,
				}),
			],
		},
	],
});

/** Branch b-1 as the branch list sends it, for the site dialog's Branch field. */
export const SITE_BRANCH = {
	branchId: "b-1",
	name: "Main branch",
	code: "MB",
	city: "Singapore",
	country: "SG",
	timeZone: "Asia/Singapore",
	status: "ACTIVE",
};

/** Department d-1 of branch b-1, which staffs every post here. */
export const POST_DEPARTMENT = {
	departmentId: "d-1",
	branchId: "b-1",
	name: "Patrol",
	status: "ACTIVE",
};
