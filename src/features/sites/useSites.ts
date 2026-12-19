import {
	skipToken,
	useMutation,
	useQuery,
	useQueryClient,
	type UseMutationResult,
	type UseQueryResult,
} from "@tanstack/react-query";
import {
	useOrganisationList,
	type OrganisationList,
} from "@/features/organisation/useOrganisationList";
import {
	createSite,
	fetchSite,
	fetchSites,
	updateSite,
	type SaveSiteBody,
	type Site,
	type SiteListQuery,
	type SiteSummary,
	type UpdateSiteBody,
} from "@/features/sites/api";
import { administrativeMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";

/** Where every site and post read of a company is kept. */
export const sitesKey = (
	companyId: string
): readonly ["organisation", string, "sites"] =>
	["organisation", companyId, "sites"] as const;

/** One site as the routes name it. */
export type SiteRef = { branchId: string; siteId: string };

/** The sites the person may read (`branch:read` somewhere), one page. */
export const useSites = (
	companyId: string,
	query: SiteListQuery
): OrganisationList<SiteSummary> =>
	useOrganisationList(
		companyId,
		"branch:read",
		["sites", "list", query],
		(signal) => fetchSites(companyId, query, signal)
	);

/** One site with its contract details; `site` undefined asks for nothing. */
export const useSite = (
	companyId: string,
	site: SiteRef | undefined
): UseQueryResult<Site> =>
	useQuery({
		queryKey: [...sitesKey(companyId), site?.branchId, site?.siteId],
		queryFn: site
			? ({ signal }): Promise<Site> =>
					fetchSite(companyId, site.branchId, site.siteId, signal)
			: skipToken,
		meta: administrativeMeta(companyId),
		retry,
	});

/** A change to a site; every site and post read of the company reloads. */
const useSiteChange = <TVariables>(
	companyId: string,
	change: (variables: TVariables) => Promise<Site>,
	successMessage:
		"organisation.sites.toast.created" | "organisation.sites.toast.updated"
): UseMutationResult<Site, Error, TVariables> => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: change,
		meta: { successMessage },
		onSuccess: () =>
			client.invalidateQueries({ queryKey: sitesKey(companyId) }),
	});
};

/** Adds an active site to a Branch. */
export const useCreateSite = (
	companyId: string
): UseMutationResult<Site, Error, { branchId: string; body: SaveSiteBody }> =>
	useSiteChange(
		companyId,
		({ branchId, body }: { branchId: string; body: SaveSiteBody }) =>
			createSite(companyId, branchId, body),
		"organisation.sites.toast.created"
	);

/** Replaces a site's fields and status. */
export const useUpdateSite = (
	companyId: string
): UseMutationResult<Site, Error, SiteRef & { body: UpdateSiteBody }> =>
	useSiteChange(
		companyId,
		({ branchId, siteId, body }: SiteRef & { body: UpdateSiteBody }) =>
			updateSite(companyId, branchId, siteId, body),
		"organisation.sites.toast.updated"
	);
