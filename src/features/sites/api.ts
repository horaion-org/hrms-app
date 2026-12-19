import { z } from "zod";
import { apiRequest, fetchList } from "@/common/api-client";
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

const memberSitePath = (companyId: string, membershipId: string): string =>
	`${companyPath(companyId)}/member-profiles/${encodeURIComponent(membershipId)}/site`;

/** The site a person is assigned to; `null` when none. */
export const fetchMemberSite = (
	companyId: string,
	membershipId: string,
	signal?: AbortSignal
): Promise<SiteAssignment | null> =>
	apiRequest(
		memberSitePath(companyId, membershipId),
		siteAssignmentSchema.nullable(),
		{ signal }
	);

/** Assigns a person to a site, or to none with `null`. */
export const setMemberSite = (
	companyId: string,
	membershipId: string,
	siteId: string | null
): Promise<SiteAssignment | null> =>
	apiRequest(
		memberSitePath(companyId, membershipId),
		siteAssignmentSchema.nullable(),
		{ method: "PUT", body: { siteId } }
	);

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
