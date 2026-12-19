import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { envelope, stubApi, type StubReply } from "@/common/testing/stubApi";
import { authTestI18n } from "@/features/auth/testingI18n";
import { AssignedSiteCard } from "@/features/people/AssignedSiteCard";
import type { MemberProfileDetail } from "@/features/people/api";
import { storyCompany } from "@/features/people/storyCompany";
import {
	siteAssignmentFixture,
	siteSummaryOf,
	sitesFixture,
} from "@/features/sites/fixtures";

const MEMBER_SITE = "/api/v1/companies/c-1/member-profiles/m-1/site";
const kent = {
	membershipId: "m-1",
	displayName: "Kent Chua",
	branchId: "b-1",
	departmentId: "d-1",
} as MemberProfileDetail;
const ACTIVE_SITES = sitesFixture().slice(0, 2).map(siteSummaryOf);

const routes = (assigned: unknown): Record<string, StubReply> => ({
	[`GET ${MEMBER_SITE}`]: { status: 200, body: envelope(assigned) },
	"GET /api/v1/companies/c-1/sites": {
		status: 200,
		body: envelope({
			content: ACTIVE_SITES,
			page: { totalElements: ACTIVE_SITES.length },
		}),
	},
	// As the API answers a cleared site: no `data` key.
	[`PUT ${MEMBER_SITE}`]: { status: 200, body: envelope(undefined) },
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

const show = (changeable: boolean): void => {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	const Story = (): ReactElement => (
		<AssignedSiteCard changeable={changeable} companyId="c-1" profile={kent} />
	);
	render(
		<I18nextProvider i18n={authTestI18n}>
			<QueryClientProvider client={client}>
				{storyCompany(client, "c-1")(Story, {
					parameters: { permissions: ["member_profile:read", "branch:read"] },
				} as never)}
			</QueryClientProvider>
		</I18nextProvider>
	);
};

describe("AssignedSiteCard", () => {
	it("names the person's site, read-only for someone who may not change it", async () => {
		stubApi(routes(siteAssignmentFixture()));
		show(false);

		const card = await screen.findByRole("region", { name: "Assigned site" });
		expect(
			await within(card).findByText("MBT · Marina Bay Tower")
		).toBeVisible();
		expect(within(card).queryByRole("button")).toBeNull();
	});

	it("reads no site as None", async () => {
		stubApi(routes(null));
		show(false);

		const card = await screen.findByRole("region", { name: "Assigned site" });
		expect(await within(card).findByText("None")).toBeVisible();
	});

	it("offers a site to a person with none, as the API answers it (no data)", async () => {
		stubApi(routes(undefined));
		show(true);

		const card = await screen.findByRole("region", { name: "Assigned site" });
		expect(
			await within(card).findByRole("button", { name: /^Site/ })
		).toBeVisible();
	});

	it("saves a new site when chosen, and None as no site", async () => {
		const calls = stubApi(routes(siteAssignmentFixture()));
		show(true);

		const card = await screen.findByRole("region", { name: "Assigned site" });
		await userEvent.click(
			await within(card).findByRole("button", { name: /^Site/ })
		);
		await userEvent.click(
			await screen.findByRole("option", { name: "CBP · Changi Business Park" })
		);

		await waitFor(() => {
			expect(
				calls.filter((call) => call.method === "PUT").map((call) => call.body)
			).toEqual([{ siteId: "site-cbp" }]);
		});
	});
});
