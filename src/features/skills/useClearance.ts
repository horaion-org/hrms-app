import {
	useOrganisationList,
	type OrganisationList,
} from "@/features/organisation/useOrganisationList";
import {
	fetchClearance,
	type ClearanceEntry,
	type ClearanceQuery,
} from "@/features/skills/api";

/** Who is not cleared today and whose required credentials expire soon; `hidden` without `member_profile:read` anywhere. */
export const useClearance = (
	companyId: string,
	query: ClearanceQuery,
	enabled = true
): OrganisationList<ClearanceEntry> =>
	useOrganisationList(
		companyId,
		"member_profile:read",
		["clearance", query],
		(signal) => fetchClearance(companyId, query, signal),
		enabled
	);
