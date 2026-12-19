import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import type { FunctionComponent } from "@/common/types";
import { envelope, stubApi } from "@/common/testing/stubApi";
import { siteOfficerFixture } from "@/features/sites/fixtures";
import {
	useRemoveSiteOfficer,
	useSetSiteOfficer,
} from "@/features/sites/useSiteOfficers";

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

const OFFICER =
	"/api/v1/companies/c-1/branches/b-1/sites/site-cbp/officers/m-1";
const ENTRY = { branchId: "b-1", siteId: "site-cbp", membershipId: "m-1" };

it.each([
	[
		"setting",
		`PUT ${OFFICER}`,
		{ status: 200, body: envelope(siteOfficerFixture()) },
		(): unknown => useSetSiteOfficer("c-1"),
		{
			...ENTRY,
			body: { status: "APPROVED", decidedOn: null, note: null },
		},
		"organisation.sites.officers.toast.saved",
	],
	[
		"removing",
		`DELETE ${OFFICER}`,
		{ status: 204 },
		(): unknown => useRemoveSiteOfficer("c-1"),
		ENTRY,
		"organisation.sites.officers.toast.removed",
	],
])(
	"%s an officer reloads this company's sites only, with its toast",
	async (_name, route, reply, hook, variables, successMessage) => {
		stubApi({ [route]: reply });
		const client = new QueryClient();
		const officers = [
			"organisation",
			"c-1",
			"sites",
			"b-1",
			"site-cbp",
			"officers",
		];
		const coverage = ["organisation", "c-1", "sites", "coverage", {}];
		const grades = ["organisation", "c-1", "grades"];
		const otherCompany = ["organisation", "c-2", "sites", "list", {}];
		for (const key of [officers, coverage, grades, otherCompany])
			client.setQueryData(key, []);
		const wrapper = ({
			children,
		}: {
			children: ReactNode;
		}): FunctionComponent => (
			<QueryClientProvider client={client}>{children}</QueryClientProvider>
		);
		const { result, unmount } = renderHook(hook, { wrapper });
		await act(async () => {
			await (
				result.current as { mutateAsync: (body: unknown) => Promise<unknown> }
			).mutateAsync(variables);
		});
		expect(client.getQueryState(officers)?.isInvalidated).toBe(true);
		expect(client.getQueryState(coverage)?.isInvalidated).toBe(true);
		expect(client.getQueryState(grades)?.isInvalidated).toBe(false);
		expect(client.getQueryState(otherCompany)?.isInvalidated).toBe(false);
		expect(client.getMutationCache().getAll()[0]?.meta?.successMessage).toBe(
			successMessage
		);
		unmount();
		client.clear();
	}
);
