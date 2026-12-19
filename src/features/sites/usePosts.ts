import {
	queryOptions,
	skipToken,
	useMutation,
	useQueries,
	useQuery,
	useQueryClient,
	type UseMutationResult,
	type UseQueryResult,
} from "@tanstack/react-query";
import type { QueryOptionsFor } from "@/common/query-client";
import {
	createPost,
	fetchPosts,
	updatePost,
	type Post,
	type SavePostBody,
	type UpdatePostBody,
} from "@/features/sites/api";
import { sitesKey, type SiteRef } from "@/features/sites/useSites";
import { administrativeMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";

const postsQuery = (
	companyId: string,
	site: SiteRef | undefined
): QueryOptionsFor<Array<Post>, Array<string | undefined>> =>
	queryOptions({
		queryKey: [...sitesKey(companyId), site?.branchId, site?.siteId, "posts"],
		queryFn: site
			? ({ signal }): Promise<Array<Post>> =>
					fetchPosts(companyId, site.branchId, site.siteId, signal)
			: skipToken,
		meta: administrativeMeta(companyId),
		retry,
	});

/** A site's posts; `site` undefined asks for nothing. */
export const usePosts = (
	companyId: string,
	site: SiteRef | undefined
): UseQueryResult<Array<Post>> => useQuery(postsQuery(companyId, site));

/** The posts of every site given, one read each, for the page's tiles; those not read yet are left out. */
export const useSitesPosts = (
	companyId: string,
	sites: ReadonlyArray<SiteRef>
): Array<Post> =>
	useQueries({
		queries: sites.map((site) => postsQuery(companyId, site)),
		combine: (results) => results.flatMap((result) => result.data ?? []),
	});

/**
 * A change to a post. Every site read reloads too, because a site counts
 * its posts and their officers.
 */
const usePostChange = <TVariables>(
	companyId: string,
	change: (variables: TVariables) => Promise<Post>,
	successMessage:
		| "organisation.sites.posts.toast.created"
		| "organisation.sites.posts.toast.updated"
): UseMutationResult<Post, Error, TVariables> => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: change,
		meta: { successMessage },
		onSuccess: () =>
			client.invalidateQueries({ queryKey: sitesKey(companyId) }),
	});
};

/** Adds an active post to a site. */
export const useCreatePost = (
	companyId: string
): UseMutationResult<Post, Error, SiteRef & { body: SavePostBody }> =>
	usePostChange(
		companyId,
		({ branchId, siteId, body }: SiteRef & { body: SavePostBody }) =>
			createPost(companyId, branchId, siteId, body),
		"organisation.sites.posts.toast.created"
	);

/** Replaces a post's fields and status. */
export const useUpdatePost = (
	companyId: string
): UseMutationResult<
	Post,
	Error,
	SiteRef & { postId: string; body: UpdatePostBody }
> =>
	usePostChange(
		companyId,
		({
			branchId,
			siteId,
			postId,
			body,
		}: SiteRef & { postId: string; body: UpdatePostBody }) =>
			updatePost(companyId, branchId, siteId, postId, body),
		"organisation.sites.posts.toast.updated"
	);
