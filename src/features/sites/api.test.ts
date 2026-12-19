import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { ApiProblemError } from "@/common/problem";
import { envelope, problemReply, stubApi } from "@/common/testing/stubApi";
import {
	createPost,
	createSite,
	fetchMemberSite,
	fetchPosts,
	fetchSite,
	fetchSiteAssignments,
	fetchSites,
	setMemberSite,
	updatePost,
	updateSite,
	type SavePostBody,
	type SaveSiteBody,
} from "@/features/sites/api";
import {
	postFixture,
	postsFixture,
	siteAssignmentFixture,
	siteFixture,
	siteSummaryOf,
	sitesFixture,
} from "@/features/sites/fixtures";

const COMPANY = "/api/v1/companies/c-1";
const SITES = `${COMPANY}/branches/b-1/sites`;
const MBT = `${SITES}/site-mbt`;

const SITE_BODY: SaveSiteBody = {
	code: "MBT",
	name: "Marina Bay Tower",
	clientName: "Marina Bay Holdings",
	address: "1 Marina Boulevard",
	siteType: null,
	contractStart: null,
	contractEnd: null,
	contractedHoursPerMonth: null,
	clientContactName: null,
	siteSupervisorMembershipId: null,
	requirements: null,
};

const POST_BODY: SavePostBody = {
	code: "MBT-P01",
	name: "Lobby",
	postType: "Static",
	departmentId: "d-1",
	officersPerShift: 2,
	minimumGradeId: null,
	requiredSkillIds: [],
};

const page = <T>(content: Array<T>): object => ({
	content,
	page: { totalElements: content.length },
});

beforeEach(() => {
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
});
afterEach(() => {
	resetApiClient();
	vi.unstubAllGlobals();
});

describe("sites client", () => {
	it("reads a page of sites, naming only the filters given", async () => {
		const calls = stubApi({
			[`GET ${COMPANY}/sites`]: {
				status: 200,
				body: envelope(page(sitesFixture().map(siteSummaryOf))),
			},
		});
		const sites = await fetchSites("c-1", {});
		await fetchSites("c-1", {
			branchId: "b-1",
			status: "ACTIVE",
			search: " mar ",
			page: 2,
		});
		expect(sites.items.map((site) => site.code)).toEqual(["MBT", "CBP", "JDC"]);
		expect(sites.total).toBe(3);
		expect(calls.map((call) => call.search)).toEqual([
			"page=0&size=100",
			"page=2&size=100&branchId=b-1&status=ACTIVE&search=mar",
		]);
	});

	it("reads a status newer than the app as unknown", async () => {
		stubApi({
			[`GET ${MBT}`]: {
				status: 200,
				body: envelope({ ...siteFixture(), status: "ARCHIVED" }),
			},
		});
		await expect(fetchSite("c-1", "b-1", "site-mbt")).resolves.toMatchObject({
			status: "UNKNOWN",
		});
	});

	it("creates and updates a site at its branch", async () => {
		const calls = stubApi({
			[`POST ${SITES}`]: { status: 201, body: envelope(siteFixture()) },
			[`PUT ${MBT}`]: {
				status: 200,
				body: envelope(siteFixture({ status: "INACTIVE" })),
			},
		});
		await createSite("c-1", "b-1", SITE_BODY);
		await expect(
			updateSite("c-1", "b-1", "site-mbt", { ...SITE_BODY, status: "INACTIVE" })
		).resolves.toMatchObject({ status: "INACTIVE" });
		expect(calls.map((call) => call.method)).toEqual(["POST", "PUT"]);
		expect(calls[0]?.body).toEqual(SITE_BODY);
		expect(calls[1]?.body).toEqual({ ...SITE_BODY, status: "INACTIVE" });
	});

	it("passes a taken code through with its code", async () => {
		stubApi({
			[`POST ${SITES}`]: problemReply(409, "SITE_CODE_CONFLICT"),
		});
		const refusal = await createSite("c-1", "b-1", SITE_BODY).catch(
			(error: unknown) => error
		);
		expect(refusal).toBeInstanceOf(ApiProblemError);
		expect((refusal as ApiProblemError).errorCode).toBe("SITE_CODE_CONFLICT");
	});
});

describe("posts client", () => {
	it("reads, creates and updates a site's posts", async () => {
		const calls = stubApi({
			[`GET ${MBT}/posts`]: { status: 200, body: envelope(postsFixture()) },
			[`POST ${MBT}/posts`]: { status: 201, body: envelope(postFixture()) },
			[`PUT ${MBT}/posts/post-mbt-p01`]: {
				status: 200,
				body: envelope(postFixture()),
			},
		});
		const posts = await fetchPosts("c-1", "b-1", "site-mbt");
		await createPost("c-1", "b-1", "site-mbt", POST_BODY);
		await updatePost("c-1", "b-1", "site-mbt", "post-mbt-p01", {
			...POST_BODY,
			status: "ACTIVE",
		});
		expect(posts[1]?.minimumGrade?.code).toBe("SSO");
		expect(calls.map((call) => call.method)).toEqual(["GET", "POST", "PUT"]);
		expect(calls[1]?.body).toEqual(POST_BODY);
		expect(calls[2]?.body).toEqual({ ...POST_BODY, status: "ACTIVE" });
	});

	it("passes a department outside the site's branch through with its code", async () => {
		stubApi({
			[`POST ${MBT}/posts`]: problemReply(
				400,
				"POST_DEPARTMENT_OUTSIDE_SITE_BRANCH"
			),
		});
		const refusal = await createPost("c-1", "b-1", "site-mbt", POST_BODY).catch(
			(error: unknown) => error
		);
		expect((refusal as ApiProblemError).errorCode).toBe(
			"POST_DEPARTMENT_OUTSIDE_SITE_BRANCH"
		);
	});
});

describe("assigned sites client", () => {
	const MEMBER_SITE = `${COMPANY}/member-profiles/m-1/site`;

	it("reads a person's site, and none as null", async () => {
		stubApi({
			[`GET ${MEMBER_SITE}`]: {
				status: 200,
				body: envelope(siteAssignmentFixture()),
			},
			[`GET ${COMPANY}/member-profiles/m-2/site`]: {
				status: 200,
				body: envelope(null),
			},
		});
		await expect(fetchMemberSite("c-1", "m-1")).resolves.toEqual(
			siteAssignmentFixture()
		);
		await expect(fetchMemberSite("c-1", "m-2")).resolves.toBeNull();
	});

	it("sets a person's site and clears it", async () => {
		const calls = stubApi({
			[`PUT ${MEMBER_SITE}`]: { status: 200, body: envelope(null) },
		});
		await setMemberSite("c-1", "m-1", "site-mbt");
		await setMemberSite("c-1", "m-1", null);
		expect(calls.map((call) => call.body)).toEqual([
			{ siteId: "site-mbt" },
			{ siteId: null },
		]);
	});

	it("reads the assigned sites of a branch or a department", async () => {
		const calls = stubApi({
			[`GET ${COMPANY}/site-assignments`]: {
				status: 200,
				body: envelope([siteAssignmentFixture()]),
			},
		});
		await expect(
			fetchSiteAssignments("c-1", { branchId: "b-1" })
		).resolves.toEqual([siteAssignmentFixture()]);
		await fetchSiteAssignments("c-1", { departmentId: "d-1" });
		expect(calls.map((call) => call.search)).toEqual([
			"branchId=b-1",
			"departmentId=d-1",
		]);
	});
});
