import {
	useMutation,
	useQueryClient,
	type UseMutationResult,
} from "@tanstack/react-query";
import {
	companyProfileKey,
	saveCompanyProfile,
	type CompanyProfile,
	type CompanyProfileBody,
} from "@/features/settings/api";

/**
 * Saves the company profile and confirms it with a toast. Only the profile
 * is read again: the advisories page reads its own answer again within 30
 * seconds, and importing it here would make settings depend on advisories.
 */
export const useSaveCompanyProfile = (
	companyId: string
): UseMutationResult<CompanyProfile, Error, CompanyProfileBody> => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: (body: CompanyProfileBody) =>
			saveCompanyProfile(companyId, body),
		meta: { successMessage: "settings.profile.saved" },
		onSuccess: () => {
			void client.invalidateQueries({
				queryKey: companyProfileKey(companyId),
			});
		},
	});
};
