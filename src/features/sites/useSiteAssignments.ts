import {
	skipToken,
	useQuery,
	type UseQueryResult,
} from "@tanstack/react-query";
import {
	fetchSiteAssignments,
	type SiteAssignment,
} from "@/features/sites/api";
import { administrativeMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";
import { useAccess } from "@/features/workspace/useAccess";

/**
 * The assigned sites of the people in scope who have one, within a Branch
 * or a Department; read by anyone holding `member_profile:read` somewhere.
 */
export const useSiteAssignments = (
	companyId: string,
	unit: { branchId?: string; departmentId?: string }
): UseQueryResult<Array<SiteAssignment>> => {
	const allowed = useAccess().canAnywhere("member_profile:read");
	return useQuery({
		queryKey: [
			"people",
			companyId,
			"site-assignments",
			unit.branchId,
			unit.departmentId,
		],
		queryFn: allowed
			? ({ signal }): Promise<Array<SiteAssignment>> =>
					fetchSiteAssignments(companyId, unit, signal)
			: skipToken,
		meta: administrativeMeta(companyId),
		retry,
	});
};
