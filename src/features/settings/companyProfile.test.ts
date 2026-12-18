import { describe, expect, it } from "vitest";
import {
	BUSINESS_TYPE_INDUSTRY,
	BUSINESS_TYPES,
	businessTypesOf,
	INDUSTRIES,
} from "@/features/settings/companyProfile";

/*
 * These lists mirror Industry.java and BusinessType.java in hrms-backend-v2
 * (features/companies/enums). A change there changes this test, and the
 * labels under settings.profile, in the same programme.
 */
describe("the company profile's lists", () => {
	it("hold the backend's industries, in its order", () => {
		expect(INDUSTRIES).toEqual([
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
		]);
	});

	it("hold the backend's business types, in its order", () => {
		expect(BUSINESS_TYPES).toEqual([
			"HOTEL",
			"SERVICED_APARTMENT",
			"ATTRACTION",
			"RESTAURANT",
			"CAFE",
			"BAR",
			"FAST_FOOD",
			"CATERING",
			"SUPERMARKET",
			"CONVENIENCE_STORE",
			"DEPARTMENT_STORE",
			"SPECIALITY_STORE",
			"HOSPITAL",
			"CLINIC",
			"NURSING_HOME",
		]);
	});

	it("give every business type an industry of the list", () => {
		for (const type of BUSINESS_TYPES)
			expect(INDUSTRIES).toContain(BUSINESS_TYPE_INDUSTRY[type]);
	});
});

describe("businessTypesOf", () => {
	it("lists an industry's business types in order", () => {
		expect(businessTypesOf("HOSPITALITY")).toEqual([
			"HOTEL",
			"SERVICED_APARTMENT",
			"ATTRACTION",
		]);
	});

	it("lists none for an industry without business types", () => {
		expect(businessTypesOf("OTHER")).toEqual([]);
	});
});
