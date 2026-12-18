import { queryOptions, skipToken } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/common/api-client";
import { companyPath } from "@/common/companyPath";
import type { QueryOptionsFor } from "@/common/query-client";
import {
	BUSINESS_TYPES,
	INDUSTRIES,
	type BusinessType,
	type Industry,
} from "@/features/settings/companyProfile";
import { administrativeMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";

const renamedCompanySchema = z.object({
	companyId: z.string(),
	name: z.string(),
});

/**
 * Renames the company (`PUT /api/v1/companies/{companyId}`), which the app
 * calls the workspace. Resolves to the name as saved: the API trims it and
 * collapses runs of spaces.
 */
export const renameCompany = async (
	companyId: string,
	name: string
): Promise<string> => {
	const renamed = await apiRequest(
		companyPath(companyId),
		renamedCompanySchema,
		{
			method: "PUT",
			body: { name: name.trim() },
		}
	);
	return renamed.name;
};

/** The company's profile: `/api/v1/companies/{companyId}/profile`. */
const companyProfilePath = (companyId: string): string =>
	`${companyPath(companyId)}/profile`;

/**
 * The company's country, industry and business type, which decide the
 * regulations its advisories compare with. Industry and business type are
 * null until chosen; a value a newer API adds reads as UNKNOWN.
 */
const companyProfileSchema = z.object({
	companyId: z.string(),
	country: z.string(),
	industry: z
		.enum([...INDUSTRIES, "UNKNOWN"])
		.nullable()
		.catch("UNKNOWN"),
	businessType: z
		.enum([...BUSINESS_TYPES, "UNKNOWN"])
		.nullable()
		.catch("UNKNOWN"),
});

export type CompanyProfile = z.infer<typeof companyProfileSchema>;

/** The profile as saved: listed values or null, never UNKNOWN. */
export type CompanyProfileBody = {
	country: string;
	industry: Industry | null;
	businessType: BusinessType | null;
};

/** Reads the company's profile. */
export const fetchCompanyProfile = (
	companyId: string,
	signal?: AbortSignal
): Promise<CompanyProfile> =>
	apiRequest(companyProfilePath(companyId), companyProfileSchema, { signal });

/** The key the company's profile is cached under. */
export const companyProfileKey = (
	companyId: string
): readonly ["settings", string, "profile"] =>
	["settings", companyId, "profile"] as const;

/** The company's profile; `allowed` false (no `company:read`) asks for nothing. */
export const companyProfileQuery = (
	companyId: string,
	allowed = true
): QueryOptionsFor<CompanyProfile, ReturnType<typeof companyProfileKey>> =>
	queryOptions({
		queryKey: companyProfileKey(companyId),
		queryFn: allowed
			? ({ signal }): Promise<CompanyProfile> =>
					fetchCompanyProfile(companyId, signal)
			: skipToken,
		meta: administrativeMeta(companyId),
		staleTime: 30_000,
		retry,
	});

/**
 * Replaces the whole profile (`PUT …/profile`): an industry or business type
 * sent as null is cleared. Resolves to the profile as saved.
 */
export const saveCompanyProfile = (
	companyId: string,
	body: CompanyProfileBody
): Promise<CompanyProfile> =>
	apiRequest(companyProfilePath(companyId), companyProfileSchema, {
		method: "PUT",
		body,
	});
