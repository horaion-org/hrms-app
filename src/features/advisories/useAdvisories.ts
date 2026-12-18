import { useQuery } from "@tanstack/react-query";
import { ApiProblemError } from "@/common/problem";
import { advisoriesQuery, type Advisories } from "@/features/advisories/api";
import { COMPANY_SCOPE } from "@/features/workspace/scopes";
import { useAccess } from "@/features/workspace/useAccess";

/**
 * The company's advisories. `hidden` when `advisory:read` isn't held
 * company-wide, whether the workspace says so up front or the API refuses
 * with a 403.
 */
export type AdvisoriesState =
	| { status: "pending" | "error" | "hidden" }
	| { status: "ready"; advisories: Advisories };

/** The current advisories, the latest check and the latest run, read only by those who may see them. */
export const useAdvisories = (companyId: string): AdvisoriesState => {
	const access = useAccess();
	const allowed = access.can("advisory:read", COMPANY_SCOPE);
	const query = useQuery(advisoriesQuery(companyId, allowed));

	if (access.status !== "ready") return { status: access.status };
	if (!allowed) return { status: "hidden" };
	if (query.error instanceof ApiProblemError && query.error.status === 403)
		return { status: "hidden" };
	if (query.isError) return { status: "error" };
	if (query.data === undefined) return { status: "pending" };
	return { status: "ready", advisories: query.data };
};
