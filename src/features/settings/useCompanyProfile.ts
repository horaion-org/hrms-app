import { useQuery } from "@tanstack/react-query";
import { ApiProblemError } from "@/common/problem";
import {
	companyProfileQuery,
	type CompanyProfile,
} from "@/features/settings/api";
import { COMPANY_SCOPE } from "@/features/workspace/scopes";
import { useAccess } from "@/features/workspace/useAccess";

/**
 * The company's profile. `hidden` when `company:read` isn't held
 * company-wide, whether the workspace says so up front or the API refuses
 * with a 403.
 */
export type CompanyProfileState =
	| { status: "pending" | "error" | "hidden" }
	| { status: "ready"; profile: CompanyProfile };

/** The company's country, industry and business type, read only by those who may see them. */
export const useCompanyProfile = (companyId: string): CompanyProfileState => {
	const access = useAccess();
	const allowed = access.can("company:read", COMPANY_SCOPE);
	const query = useQuery(companyProfileQuery(companyId, allowed));

	if (access.status !== "ready") return { status: access.status };
	if (!allowed) return { status: "hidden" };
	if (query.error instanceof ApiProblemError && query.error.status === 403)
		return { status: "hidden" };
	if (query.isError) return { status: "error" };
	if (query.data === undefined) return { status: "pending" };
	return { status: "ready", profile: query.data };
};
