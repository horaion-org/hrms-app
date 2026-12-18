import { useQuery } from "@tanstack/react-query";
import { advisoriesQuery } from "@/features/advisories/api";
import { breakLawOf, type BreakLaw } from "@/features/advisories/breakLaw";
import { COMPANY_SCOPE } from "@/features/workspace/scopes";
import { useAccess } from "@/features/workspace/useAccess";

/**
 * The law on breaks, for the shift dialog's warning. Read only while
 * `wanted` (the dialog is open) and only by people who may read advisories;
 * anyone else, a failed read or a country without the figure has none, and
 * the dialog shows no warning.
 */
export const useBreakLaw = (
	companyId: string,
	wanted: boolean
): BreakLaw | undefined => {
	const access = useAccess();
	const allowed = wanted && access.can("advisory:read", COMPANY_SCOPE);
	const query = useQuery(advisoriesQuery(companyId, allowed));
	return allowed && query.data !== undefined
		? breakLawOf(query.data)
		: undefined;
};
