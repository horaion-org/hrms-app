import { z } from "zod";
import { apiRequest, apiRequestVoid, fetchList } from "@/common/api-client";
import { companyPath } from "@/common/companyPath";
import { gradeSummarySchema, type ListPage } from "@/common/schemas";
import type { IsoDate } from "@/components/forms/Calendar";
import { LIST_PAGE_SIZE } from "@/features/organisation/api";

/*
 * The sites API: a company's client sites, each in one Branch, and the posts
 * a site needs staffed, each staffed by one Department of that Branch. Sites
 * and posts are read and changed under the `branch` keys at the site's
 * Branch; a person's assigned site under `member_profile`, at their unit.
 * Shapes follow `00_design.md`, "API contract" (2026-12-19).
 */

// A status a newer API adds reads as UNKNOWN instead of failing the whole answer.
const siteStatusSchema = z
	.enum(["ACTIVE", "INACTIVE", "UNKNOWN"])
	.catch("UNKNOWN");

/** A site's or post's lifecycle; neither is ever deleted. */
export type SiteStatus = z.infer<typeof siteStatusSchema>;

/** The longest site code the API keeps; fixed once the site is made. */
export const SITE_CODE_MAX_LENGTH = 16;
/** The longest post code the API keeps. */
export const POST_CODE_MAX_LENGTH = 20;
/** The most officers one post may need on a shift. */
export const OFFICERS_PER_SHIFT_MAX = 50;

const siteSummarySchema = z.object({
	siteId: z.string(),
	branchId: z.string(),
	/** The short code, such as MBT; every post shift's group. */
	code: z.string(),
	name: z.string(),
	siteType: z.string().nullable(),
	status: siteStatusSchema,
	contractEnd: z.string().nullable(),
	postCount: z.number().int(),
});

/** A site as the list names it. */
export type SiteSummary = z.infer<typeof siteSummarySchema>;

const siteSchema = siteSummarySchema.extend({
	clientName: z.string(),
	address: z.string(),
	contractStart: z.string().nullable(),
	contractedHoursPerMonth: z.number().nullable(),
	clientContactName: z.string().nullable(),
	siteSupervisorMembershipId: z.string().nullable(),
	requirements: z.string().nullable(),
	/** Officers per shift summed over the site's active posts. */
	officersPerShiftTotal: z.number().int(),
	/** Only the officers approved for the site may be deployed there; an older API sends none. */
	approvedOfficersOnly: z.boolean().catch(false),
});

/** One client site with its contract details. */
export type Site = z.infer<typeof siteSchema>;

const postSchema = z.object({
	postId: z.string(),
	siteId: z.string(),
	/** The Department that staffs the post; in the site's Branch. */
	departmentId: z.string(),
	code: z.string(),
	name: z.string(),
	postType: z.string(),
	officersPerShift: z.number().int(),
	/** The least grade a person needs to work the post; `null` when any. */
	minimumGrade: gradeSummarySchema.nullable(),
	requiredSkills: z.array(z.object({ skillId: z.string(), name: z.string() })),
	status: siteStatusSchema,
});

/** One post of a site: a place officers stand on every shift. */
export type Post = z.infer<typeof postSchema>;

const siteAssignmentSchema = z.object({
	membershipId: z.string(),
	siteId: z.string(),
	siteCode: z.string(),
	siteName: z.string(),
});

/** The site a person is assigned to. */
export type SiteAssignment = z.infer<typeof siteAssignmentSchema>;

// The API leaves `data` out when the person has no site, so absent reads as null.
const assignedSiteSchema = siteAssignmentSchema
	.nullish()
	.transform((assignment) => assignment ?? null);

// A status a newer API adds reads as UNKNOWN instead of failing the whole list.
const siteOfficerStatusSchema = z
	.enum(["APPROVED", "NOT_TO_BE_DEPLOYED", "UNKNOWN"])
	.catch("UNKNOWN");

/** Whether a person is approved for a site or not to be deployed there. */
export type SiteOfficerStatus = z.infer<typeof siteOfficerStatusSchema>;

/** The longest note the API keeps on a site's officer entry. */
export const SITE_OFFICER_NOTE_MAX_LENGTH = 200;

const siteOfficerSchema = z.object({
	membershipId: z.string(),
	displayName: z.string(),
	status: siteOfficerStatusSchema,
	/** When the decision was made; informational, it does not limit. */
	decidedOn: z.string().nullable(),
	/** Confidential: shown only in the site's officers card, never in a toast, URL or log. */
	note: z.string().nullable(),
});

/** One person on a site's officers list. */
export type SiteOfficer = z.infer<typeof siteOfficerSchema>;

/** What setting a person's entry on a site's officers list sends. */
export type SiteOfficerBody = {
	status: "APPROVED" | "NOT_TO_BE_DEPLOYED";
	decidedOn: IsoDate | null;
	note: string | null;
};

const postCoverageSchema = z.object({
	postId: z.string(),
	/** Officers the post needs over the days, from its live shifts. */
	required: z.number().int(),
	/** Working cells on live rosters on the post's shifts. */
	filled: z.number().int(),
	/** The days' shortfalls summed, days without a roster included. */
	open: z.number().int(),
	/** Days no live roster of the post's Department covers. */
	daysWithoutRoster: z.number().int(),
});

/** One post's staffing over a date range. */
export type PostCoverage = z.infer<typeof postCoverageSchema>;

const siteCoverageEntrySchema = z.object({
	siteId: z.string(),
	contractedHoursPerMonth: z.number().nullable(),
	/** Paid minutes of the working cells on the site's posts. */
	rosteredMinutes: z.number().int(),
	posts: z.array(postCoverageSchema),
});

const siteCoverageSchema = z.object({
	from: z.string(),
	to: z.string(),
	sites: z.array(siteCoverageEntrySchema),
});

/** The staffing of every site in reach over a date range, post by post. */
export type SiteCoverage = z.infer<typeof siteCoverageSchema>;

/** What the coverage read may be narrowed by; `from` and `to` are both included, at most 62 days. */
export type SiteCoverageQuery = {
	from: IsoDate;
	to: IsoDate;
	branchId?: string;
	siteId?: string;
};

/** What creating a site sends; `code` is ignored on update. */
export type SaveSiteBody = {
	code: string;
	name: string;
	clientName: string;
	address: string;
	siteType: string | null;
	contractStart: IsoDate | null;
	contractEnd: IsoDate | null;
	contractedHoursPerMonth: number | null;
	clientContactName: string | null;
	siteSupervisorMembershipId: string | null;
	requirements: string | null;
	approvedOfficersOnly: boolean;
};

/** What updating a site sends: its fields and the status to keep or set. */
export type UpdateSiteBody = SaveSiteBody & { status: "ACTIVE" | "INACTIVE" };

/** What creating a post sends. */
export type SavePostBody = {
	code: string;
	name: string;
	postType: string;
	departmentId: string;
	officersPerShift: number;
	minimumGradeId: string | null;
	requiredSkillIds: Array<string>;
};

/** What updating a post sends: its fields and the status to keep or set. */
export type UpdatePostBody = SavePostBody & { status: "ACTIVE" | "INACTIVE" };

/** What the site list may be narrowed by; `page` counts from 0. */
export type SiteListQuery = {
	branchId?: string;
	status?: "ACTIVE" | "INACTIVE";
	search?: string;
	page?: number;
};

const sitePath = (
	companyId: string,
	branchId: string,
	siteId?: string
): string => {
	const sites = `${companyPath(companyId)}/branches/${encodeURIComponent(branchId)}/sites`;
	return siteId === undefined
		? sites
		: `${sites}/${encodeURIComponent(siteId)}`;
};

const postsPath = (
	companyId: string,
	branchId: string,
	siteId: string
): string => `${sitePath(companyId, branchId, siteId)}/posts`;

/** The sites the person may read, within one Branch when given. */
export const fetchSites = (
	companyId: string,
	{ branchId, status, search, page = 0 }: SiteListQuery,
	signal?: AbortSignal
): Promise<ListPage<SiteSummary>> => {
	const query = new URLSearchParams({
		page: String(page),
		size: String(LIST_PAGE_SIZE),
	});
	if (branchId) query.set("branchId", branchId);
	if (status) query.set("status", status);
	if (search?.trim()) query.set("search", search.trim());
	return fetchList(
		`${companyPath(companyId)}/sites?${query.toString()}`,
		siteSummarySchema,
		signal
	);
};

/** One site with its contract details. */
export const fetchSite = (
	companyId: string,
	branchId: string,
	siteId: string,
	signal?: AbortSignal
): Promise<Site> =>
	apiRequest(sitePath(companyId, branchId, siteId), siteSchema, { signal });

/** Adds an active site to a Branch. */
export const createSite = (
	companyId: string,
	branchId: string,
	body: SaveSiteBody
): Promise<Site> =>
	apiRequest(sitePath(companyId, branchId), siteSchema, {
		method: "POST",
		body,
	});

/** Replaces a site's fields and status; its code stays. */
export const updateSite = (
	companyId: string,
	branchId: string,
	siteId: string,
	body: UpdateSiteBody
): Promise<Site> =>
	apiRequest(sitePath(companyId, branchId, siteId), siteSchema, {
		method: "PUT",
		body,
	});

/** A site's posts. */
export const fetchPosts = (
	companyId: string,
	branchId: string,
	siteId: string,
	signal?: AbortSignal
): Promise<Array<Post>> =>
	apiRequest(postsPath(companyId, branchId, siteId), z.array(postSchema), {
		signal,
	});

/** Adds an active post to a site. */
export const createPost = (
	companyId: string,
	branchId: string,
	siteId: string,
	body: SavePostBody
): Promise<Post> =>
	apiRequest(postsPath(companyId, branchId, siteId), postSchema, {
		method: "POST",
		body,
	});

/** Replaces a post's fields and status. */
export const updatePost = (
	companyId: string,
	branchId: string,
	siteId: string,
	postId: string,
	body: UpdatePostBody
): Promise<Post> =>
	apiRequest(
		`${postsPath(companyId, branchId, siteId)}/${encodeURIComponent(postId)}`,
		postSchema,
		{ method: "PUT", body }
	);

const siteOfficersPath = (
	companyId: string,
	branchId: string,
	siteId: string,
	membershipId?: string
): string => {
	const officers = `${sitePath(companyId, branchId, siteId)}/officers`;
	return membershipId === undefined
		? officers
		: `${officers}/${encodeURIComponent(membershipId)}`;
};

/** A site's officers list: who is approved there and who is not to be deployed. */
export const fetchSiteOfficers = (
	companyId: string,
	branchId: string,
	siteId: string,
	signal?: AbortSignal
): Promise<Array<SiteOfficer>> =>
	apiRequest(
		siteOfficersPath(companyId, branchId, siteId),
		z.array(siteOfficerSchema),
		{ signal }
	);

/** Adds or replaces a person's entry on a site's officers list. */
export const setSiteOfficer = (
	companyId: string,
	branchId: string,
	siteId: string,
	membershipId: string,
	body: SiteOfficerBody
): Promise<SiteOfficer> =>
	apiRequest(
		siteOfficersPath(companyId, branchId, siteId, membershipId),
		siteOfficerSchema,
		{ method: "PUT", body }
	);

/** Takes a person off a site's officers list. */
export const removeSiteOfficer = (
	companyId: string,
	branchId: string,
	siteId: string,
	membershipId: string
): Promise<void> =>
	apiRequestVoid(siteOfficersPath(companyId, branchId, siteId, membershipId), {
		method: "DELETE",
	});

/** How the posts of the sites in reach are staffed over the days given. */
export const fetchSiteCoverage = (
	companyId: string,
	{ from, to, branchId, siteId }: SiteCoverageQuery,
	signal?: AbortSignal
): Promise<SiteCoverage> => {
	const query = new URLSearchParams({ from, to });
	if (branchId) query.set("branchId", branchId);
	if (siteId) query.set("siteId", siteId);
	return apiRequest(
		`${companyPath(companyId)}/site-coverage?${query.toString()}`,
		siteCoverageSchema,
		{ signal }
	);
};

const memberSitePath = (companyId: string, membershipId: string): string =>
	`${companyPath(companyId)}/member-profiles/${encodeURIComponent(membershipId)}/site`;

/** The site a person is assigned to; `null` when none. */
export const fetchMemberSite = (
	companyId: string,
	membershipId: string,
	signal?: AbortSignal
): Promise<SiteAssignment | null> =>
	apiRequest(memberSitePath(companyId, membershipId), assignedSiteSchema, {
		signal,
	});

/** Assigns a person to a site, or to none with `null`. */
export const setMemberSite = (
	companyId: string,
	membershipId: string,
	siteId: string | null
): Promise<SiteAssignment | null> =>
	apiRequest(memberSitePath(companyId, membershipId), assignedSiteSchema, {
		method: "PUT",
		body: { siteId },
	});

/** The assigned sites of the people in scope who have one, within a Branch or a Department. */
export const fetchSiteAssignments = (
	companyId: string,
	{ branchId, departmentId }: { branchId?: string; departmentId?: string },
	signal?: AbortSignal
): Promise<Array<SiteAssignment>> => {
	const query = new URLSearchParams();
	if (branchId) query.set("branchId", branchId);
	if (departmentId) query.set("departmentId", departmentId);
	const search = query.toString();
	return apiRequest(
		`${companyPath(companyId)}/site-assignments${search ? `?${search}` : ""}`,
		z.array(siteAssignmentSchema),
		{ signal }
	);
};
