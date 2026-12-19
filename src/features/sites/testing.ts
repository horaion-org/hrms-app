import { screen } from "@testing-library/react";
import { vi } from "vitest";
import { resetApiClient } from "@/common/api-client";
import { companyWideWorkspace } from "@/common/testing/effectiveWorkspace";
import {
	currentUserReply,
	openApp,
	type OpenedApp,
} from "@/common/testing/openApp";
import {
	accessPassReply,
	envelope,
	type StubReply,
} from "@/common/testing/stubApi";
import { endSession } from "@/features/auth/session";
import { renderAuthApp } from "@/features/auth/testing";
import { gradeLadderFixture, gradeSummaryOf } from "@/features/grades/fixtures";
import { overviewFixture, skillFixture } from "@/features/skills/fixtures";
import {
	POST_DEPARTMENT,
	SITE_BRANCH,
	postsFixture,
	siteCoverageFixture,
	siteOfficersFixture,
	siteSummaryOf,
	sitesFixture,
} from "@/features/sites/fixtures";

/*
 * The signed-in app on the Sites and posts page, for the page's and its
 * dialogs' tests: company c-1, branch b-1, every site and post of
 * `fixtures.ts` (CBP's two officers, the coverage of both sites), and the
 * lists the dialogs offer.
 */

export const COMPANY = "/api/v1/companies/c-1";
export const SITES = `${COMPANY}/branches/b-1/sites`;
export const DEPARTMENT_SHIFTS = `${COMPANY}/branches/b-1/departments/d-1/shifts`;

/** Every key the page and its dialogs use. */
export const EVERY_KEY = [
	"branch:read",
	"branch:update",
	"department:read",
	"job_title:read",
	"member_profile:read",
	"skill:read",
	"shift:read",
	"shift:create",
	"shift:update",
];

const ok = (data: unknown, status = 200): StubReply => ({
	status,
	body: envelope(data),
});
const page = (content: Array<unknown>): StubReply =>
	ok({ content, page: { totalElements: content.length } });

const [so, sso] = gradeLadderFixture();
const jobTitle = (
	jobTitleId: string,
	name: string,
	grade: typeof so
): Record<string, unknown> => ({
	jobTitleId,
	branchId: "b-1",
	branchName: "Main branch",
	departmentId: "d-1",
	departmentName: "Patrol",
	name,
	description: null,
	status: "ACTIVE",
	holderCount: 1,
	grade: grade ? gradeSummaryOf(grade) : null,
});

/** Patrol's job titles: an officer (SO) and a senior officer (SSO). */
export const PATROL_JOB_TITLES = [
	jobTitle("jt-officer", "Security Officer", so),
	jobTitle("jt-senior", "Senior Security Officer", sso),
];

/** The routes the page and its dialogs read, with `permissions` company-wide. */
export const sitesRoutes = (
	permissions: Array<string> = EVERY_KEY
): Record<string, StubReply> => {
	const [mbt, cbp] = sitesFixture();
	const posts = postsFixture();
	return {
		"POST /api/v1/public/sessions/refreshes": accessPassReply(),
		"GET /api/v1/me": currentUserReply(),
		"GET /api/v1/me/workspace": ok(companyWideWorkspace(permissions)),
		[`GET ${COMPANY}/sites`]: page(sitesFixture().map(siteSummaryOf)),
		[`GET ${SITES}/site-mbt`]: ok(mbt),
		[`GET ${SITES}/site-cbp`]: ok(cbp),
		[`GET ${SITES}/site-mbt/posts`]: ok(
			posts.filter((post) => post.siteId === "site-mbt")
		),
		[`GET ${SITES}/site-cbp/posts`]: ok(
			posts.filter((post) => post.siteId === "site-cbp")
		),
		[`GET ${SITES}/site-mbt/officers`]: ok([]),
		[`GET ${SITES}/site-cbp/officers`]: ok(siteOfficersFixture()),
		// The week's and the month's reads both answer the same counts.
		[`GET ${COMPANY}/site-coverage`]: ok(siteCoverageFixture()),
		[`GET ${COMPANY}/shifts`]: ok([]),
		[`GET ${COMPANY}/branches`]: page([SITE_BRANCH]),
		[`GET ${COMPANY}/departments`]: page([POST_DEPARTMENT]),
		[`GET ${COMPANY}/job-titles`]: page(PATROL_JOB_TITLES),
		[`GET ${COMPANY}/grades`]: ok(gradeLadderFixture()),
		[`GET ${COMPANY}/skill-overview`]: page([overviewFixture(skillFixture())]),
		[`GET ${COMPANY}/me/colleagues`]: page([]),
	};
};

let app: OpenedApp | undefined;

/** Opens the page, on `search` when given, and waits for its site list. */
export const openSites = async (search = ""): Promise<HTMLElement> => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	app = await openApp(`/organisation/sites${search}`);
	renderAuthApp(app);
	return screen.findByRole("table", { name: "Sites" });
};

/** Signs out and forgets everything `openSites` set up; call after each test. */
export const closeSites = (): void => {
	app?.disconnect();
	app?.queryClient.clear();
	app = undefined;
	endSession("expired");
	resetApiClient();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	localStorage.clear();
};
