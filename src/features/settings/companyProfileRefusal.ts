import type { TFunction } from "i18next";
import { mapRefusal } from "@/common/refusal";

/** Where a refused save lands: on the country field, or as the form's alert. */
export type CompanyProfileRefusal = { country?: string; message?: string };

/** Server codes select frontend-owned copy; untrusted server prose is never displayed. */
export const companyProfileRefusal = (
	error: unknown,
	t: TFunction
): CompanyProfileRefusal => {
	const refusal = mapRefusal(error, {
		alerts: { "400 INVALID_COMPANY_PROFILE": t("settings.profile.rejected") },
		fieldErrors: {
			country: {
				field: "country",
				message: t("settings.profile.validation.country"),
			},
		},
		forbidden: t("settings.profile.forbidden"),
		stillUpdating: t("organisation.stillUpdatingWrite"),
		failed: t("settings.profile.saveFailed"),
	});
	return { country: refusal.fields.country, message: refusal.message };
};
