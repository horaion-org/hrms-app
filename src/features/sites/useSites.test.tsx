import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import type { FunctionComponent } from "@/common/types";
import { envelope, stubApi } from "@/common/testing/stubApi";
import { postFixture, siteFixture } from "@/features/sites/fixtures";
import { useSetMemberSite } from "@/features/sites/useMemberSite";
import { useCreatePost } from "@/features/sites/usePosts";
import { useCreateSite } from "@/features/sites/useSites";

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

const SITES = "/api/v1/companies/c-1/branches/b-1/sites";

it.each([
	[
		"site",
		`POST ${SITES}`,
		siteFixture(),
		(): unknown => useCreateSite("c-1"),
		{ branchId: "b-1", body: {} },
		"organisation.sites.toast.created",
	],
	[
		"post",
		`POST ${SITES}/site-mbt/posts`,
		postFixture(),
		(): unknown => useCreatePost("c-1"),
		{ branchId: "b-1", siteId: "site-mbt", body: {} },
		"organisation.sites.posts.toast.created",
	],
])(
	"creating a %s reloads this company's sites only, with its toast",
	async (_name, route, reply, hook, variables, successMessage) => {
		stubApi({ [route]: { status: 201, body: envelope(reply) } });
		const client = new QueryClient();
		const list = ["organisation", "c-1", "sites", "list", {}];
		const posts = ["organisation", "c-1", "sites", "b-1", "site-mbt", "posts"];
		const grades = ["organisation", "c-1", "grades"];
		const otherCompany = ["organisation", "c-2", "sites", "list", {}];
		for (const key of [list, posts, grades, otherCompany])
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
		expect(client.getQueryState(list)?.isInvalidated).toBe(true);
		expect(client.getQueryState(posts)?.isInvalidated).toBe(true);
		expect(client.getQueryState(grades)?.isInvalidated).toBe(false);
		expect(client.getQueryState(otherCompany)?.isInvalidated).toBe(false);
		expect(client.getMutationCache().getAll()[0]?.meta?.successMessage).toBe(
			successMessage
		);
		unmount();
		client.clear();
	}
);

it("setting a person's site reloads this company's people reads", async () => {
	stubApi({
		"PUT /api/v1/companies/c-1/member-profiles/m-1/site": {
			status: 200,
			body: envelope(null),
		},
	});
	const client = new QueryClient();
	const profile = ["people", "c-1", "profile", "m-1", "site"];
	const assignments = ["people", "c-1", "site-assignments", "b-1", undefined];
	const otherCompany = ["people", "c-2", "site-assignments", "b-1", undefined];
	for (const key of [profile, assignments, otherCompany])
		client.setQueryData(key, []);
	const wrapper = ({
		children,
	}: {
		children: ReactNode;
	}): FunctionComponent => (
		<QueryClientProvider client={client}>{children}</QueryClientProvider>
	);
	const { result, unmount } = renderHook(() => useSetMemberSite("c-1", "m-1"), {
		wrapper,
	});
	await act(async () => {
		await result.current.mutateAsync(null);
	});
	expect(client.getQueryState(profile)?.isInvalidated).toBe(true);
	expect(client.getQueryState(assignments)?.isInvalidated).toBe(true);
	expect(client.getQueryState(otherCompany)?.isInvalidated).toBe(false);
	unmount();
	client.clear();
});
