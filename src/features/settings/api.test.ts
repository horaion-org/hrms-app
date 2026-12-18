import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { envelope, stubApi } from "@/common/testing/stubApi";
import {
	fetchCompanyProfile,
	saveCompanyProfile,
} from "@/features/settings/api";
import {
	COMPANY_PROFILE_FIXTURE,
	EMPTY_COMPANY_PROFILE_FIXTURE,
} from "@/features/settings/fixtures";

const PROFILE = "/api/v1/companies/c-1/profile";

beforeEach(() => {
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
});
afterEach(() => {
	resetApiClient();
	vi.unstubAllGlobals();
});

describe("company profile client", () => {
	it("reads the profile as sent", async () => {
		stubApi({
			[`GET ${PROFILE}`]: {
				status: 200,
				body: envelope(COMPANY_PROFILE_FIXTURE),
			},
		});

		expect(await fetchCompanyProfile("c-1")).toEqual(COMPANY_PROFILE_FIXTURE);
	});

	it("keeps an industry and business type not yet chosen as null", async () => {
		stubApi({
			[`GET ${PROFILE}`]: {
				status: 200,
				body: envelope(EMPTY_COMPANY_PROFILE_FIXTURE),
			},
		});

		const profile = await fetchCompanyProfile("c-1");

		expect(profile.industry).toBeNull();
		expect(profile.businessType).toBeNull();
	});

	it("reads an industry or business type a newer API adds as UNKNOWN", async () => {
		stubApi({
			[`GET ${PROFILE}`]: {
				status: 200,
				body: envelope({
					...COMPANY_PROFILE_FIXTURE,
					industry: "AVIATION",
					businessType: "AIRLINE",
				}),
			},
		});

		const profile = await fetchCompanyProfile("c-1");

		expect(profile.industry).toBe("UNKNOWN");
		expect(profile.businessType).toBe("UNKNOWN");
	});

	it("puts the whole profile", async () => {
		const calls = stubApi({
			[`PUT ${PROFILE}`]: {
				status: 200,
				body: envelope(COMPANY_PROFILE_FIXTURE),
			},
		});

		const saved = await saveCompanyProfile("c-1", {
			country: "SG",
			industry: "HOSPITALITY",
			businessType: null,
		});

		expect(calls[0]?.body).toEqual({
			country: "SG",
			industry: "HOSPITALITY",
			businessType: null,
		});
		expect(saved).toEqual(COMPANY_PROFILE_FIXTURE);
	});
});
