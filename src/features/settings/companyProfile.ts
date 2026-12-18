/*
 * The company profile's closed lists, mirrored once from hrms-backend-v2
 * (features/companies/enums/Industry.java and BusinessType.java). Both
 * sides are closed lists: change the two together. A value this build does
 * not know reads as "UNKNOWN" (`api.ts`), so a newer API never fails the page.
 */

/**
 * The industries a company can choose, in the order of Industry.java.
 * Labels: `settings.profile.industries.<code>`.
 */
export const INDUSTRIES = [
	"HOSPITALITY",
	"FOOD_AND_BEVERAGE",
	"RETAIL",
	"HEALTHCARE",
	"SECURITY",
	"CLEANING",
	"LOGISTICS",
	"MANUFACTURING",
	"CONSTRUCTION",
	"EDUCATION",
	"OTHER",
] as const;

export type Industry = (typeof INDUSTRIES)[number];

/**
 * Each business type with the one industry it belongs to, in the order of
 * BusinessType.java. Labels: `settings.profile.businessTypes.<code>`.
 */
export const BUSINESS_TYPE_INDUSTRY = {
	HOTEL: "HOSPITALITY",
	SERVICED_APARTMENT: "HOSPITALITY",
	ATTRACTION: "HOSPITALITY",
	RESTAURANT: "FOOD_AND_BEVERAGE",
	CAFE: "FOOD_AND_BEVERAGE",
	BAR: "FOOD_AND_BEVERAGE",
	FAST_FOOD: "FOOD_AND_BEVERAGE",
	CATERING: "FOOD_AND_BEVERAGE",
	SUPERMARKET: "RETAIL",
	CONVENIENCE_STORE: "RETAIL",
	DEPARTMENT_STORE: "RETAIL",
	SPECIALITY_STORE: "RETAIL",
	HOSPITAL: "HEALTHCARE",
	CLINIC: "HEALTHCARE",
	NURSING_HOME: "HEALTHCARE",
} as const satisfies Record<string, Industry>;

export type BusinessType = keyof typeof BUSINESS_TYPE_INDUSTRY;

const isBusinessType = (value: string): value is BusinessType =>
	Object.prototype.hasOwnProperty.call(BUSINESS_TYPE_INDUSTRY, value);

/** Every business type, in the backend's order. */
export const BUSINESS_TYPES: ReadonlyArray<BusinessType> = Object.keys(
	BUSINESS_TYPE_INDUSTRY
).filter(isBusinessType);

/** The business types of one industry, in order; none for an industry without any, such as OTHER. */
export const businessTypesOf = (industry: Industry): Array<BusinessType> =>
	BUSINESS_TYPES.filter((type) => BUSINESS_TYPE_INDUSTRY[type] === industry);
