import type { TFunction } from "i18next";
import { z } from "zod";
import type {
	CompanyProfile,
	CompanyProfileBody,
} from "@/features/settings/api";
import { BUSINESS_TYPES, INDUSTRIES } from "@/features/settings/companyProfile";

/** What the form holds: the profile as read, where UNKNOWN is a value this build does not list. */
export type CompanyProfileValues = Pick<
	CompanyProfile,
	"country" | "industry" | "businessType"
>;

/** A country is required; an UNKNOWN industry or business type must be replaced by a listed one before saving. */
export const companyProfileSchema = (
	t: TFunction
): z.ZodType<CompanyProfileValues, CompanyProfileValues> =>
	z.object({
		country: z.string().min(1, t("settings.profile.validation.country")),
		industry: z
			.enum([...INDUSTRIES, "UNKNOWN"])
			.nullable()
			.refine(
				(value) => value !== "UNKNOWN",
				t("settings.profile.validation.industry")
			),
		businessType: z
			.enum([...BUSINESS_TYPES, "UNKNOWN"])
			.nullable()
			.refine(
				(value) => value !== "UNKNOWN",
				t("settings.profile.validation.businessType")
			),
	});

/** The profile as sent: the schema has already refused UNKNOWN, so it never reaches the API. */
export const toProfileBody = (
	values: CompanyProfileValues
): CompanyProfileBody => ({
	country: values.country,
	industry: values.industry === "UNKNOWN" ? null : values.industry,
	businessType: values.businessType === "UNKNOWN" ? null : values.businessType,
});
