import type { CompanyProfile } from "@/features/settings/api";

/** A company profile as the API answers it: a hotel in Singapore. */
export const COMPANY_PROFILE_FIXTURE: CompanyProfile = {
	companyId: "c-1",
	country: "SG",
	industry: "HOSPITALITY",
	businessType: "HOTEL",
};

/** A profile before anything is chosen: the country the API starts with, nothing else. */
export const EMPTY_COMPANY_PROFILE_FIXTURE: CompanyProfile = {
	companyId: "c-1",
	country: "SG",
	industry: null,
	businessType: null,
};
