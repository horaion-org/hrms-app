import {
	skipToken,
	useMutation,
	useQuery,
	useQueryClient,
	type UseMutationResult,
	type UseQueryResult,
} from "@tanstack/react-query";
import {
	fetchSiteOfficers,
	removeSiteOfficer,
	setSiteOfficer,
	type SiteOfficer,
	type SiteOfficerBody,
} from "@/features/sites/api";
import { sitesKey, type SiteRef } from "@/features/sites/useSites";
import { administrativeMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";

/** One person's entry on one site's officers list, as the routes name it. */
export type SiteOfficerRef = SiteRef & { membershipId: string };

/**
 * A site's officers list (`branch:update` at the site's Branch); `site`
 * undefined asks for nothing, as for a reader who may not change the site.
 */
export const useSiteOfficers = (
	companyId: string,
	site: SiteRef | undefined
): UseQueryResult<Array<SiteOfficer>> =>
	useQuery({
		queryKey: [
			...sitesKey(companyId),
			site?.branchId,
			site?.siteId,
			"officers",
		],
		queryFn: site
			? ({ signal }): Promise<Array<SiteOfficer>> =>
					fetchSiteOfficers(companyId, site.branchId, site.siteId, signal)
			: skipToken,
		meta: administrativeMeta(companyId),
		retry,
	});

/** A change to a site's officers list; every site read of the company reloads. */
const useSiteOfficerChange = <TVariables, TResult>(
	companyId: string,
	change: (variables: TVariables) => Promise<TResult>,
	successMessage:
		| "organisation.sites.officers.toast.saved"
		| "organisation.sites.officers.toast.removed"
): UseMutationResult<TResult, Error, TVariables> => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: change,
		meta: { successMessage },
		onSuccess: () =>
			client.invalidateQueries({ queryKey: sitesKey(companyId) }),
	});
};

/** Adds or replaces a person's entry on a site's officers list. */
export const useSetSiteOfficer = (
	companyId: string
): UseMutationResult<
	SiteOfficer,
	Error,
	SiteOfficerRef & { body: SiteOfficerBody }
> =>
	useSiteOfficerChange(
		companyId,
		({
			branchId,
			siteId,
			membershipId,
			body,
		}: SiteOfficerRef & { body: SiteOfficerBody }) =>
			setSiteOfficer(companyId, branchId, siteId, membershipId, body),
		"organisation.sites.officers.toast.saved"
	);

/** Takes a person off a site's officers list. */
export const useRemoveSiteOfficer = (
	companyId: string
): UseMutationResult<void, Error, SiteOfficerRef> =>
	useSiteOfficerChange(
		companyId,
		({ branchId, siteId, membershipId }: SiteOfficerRef) =>
			removeSiteOfficer(companyId, branchId, siteId, membershipId),
		"organisation.sites.officers.toast.removed"
	);
