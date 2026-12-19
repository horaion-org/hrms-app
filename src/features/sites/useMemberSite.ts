import {
	useMutation,
	useQuery,
	useQueryClient,
	type UseMutationResult,
	type UseQueryResult,
} from "@tanstack/react-query";
import {
	fetchMemberSite,
	setMemberSite,
	type SiteAssignment,
} from "@/features/sites/api";
import { administrativeMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";

/** A person's assigned site, under their profile's reads; `null` when none. */
export const useMemberSite = (
	companyId: string,
	membershipId: string
): UseQueryResult<SiteAssignment | null> =>
	useQuery({
		queryKey: ["people", companyId, "profile", membershipId, "site"],
		queryFn: ({ signal }) => fetchMemberSite(companyId, membershipId, signal),
		meta: administrativeMeta(companyId),
		retry,
	});

/**
 * Assigns the person to a site, or to none with `null`. Every people read of
 * the company reloads, because the People list shows each person's site.
 */
export const useSetMemberSite = (
	companyId: string,
	membershipId: string
): UseMutationResult<SiteAssignment | null, Error, string | null> => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: (siteId: string | null) =>
			setMemberSite(companyId, membershipId, siteId),
		meta: { successMessage: "people.site.toast.saved" },
		onSuccess: () =>
			client.invalidateQueries({ queryKey: ["people", companyId] }),
	});
};
