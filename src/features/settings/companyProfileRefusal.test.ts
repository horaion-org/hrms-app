import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { ApiProblemError } from "@/common/problem";
import { companyProfileRefusal } from "@/features/settings/companyProfileRefusal";

const t = ((key: string) => key) as unknown as TFunction;

const problem = (
	status: number,
	errorCode: string,
	fieldErrors: Array<{ field: string; message: string }> = []
): ApiProblemError =>
	new ApiProblemError({
		message: "Refused",
		status,
		errorCode,
		fieldErrors,
		reason: "http",
	});

describe("companyProfileRefusal", () => {
	it("puts a blank country on the country field", () => {
		expect(
			companyProfileRefusal(
				problem(400, "VALIDATION_FAILED", [{ field: "country", message: "x" }]),
				t
			)
		).toEqual({
			country: "settings.profile.validation.country",
			message: undefined,
		});
	});

	it("explains a business type of another industry, or an unknown country, as the alert", () => {
		expect(
			companyProfileRefusal(problem(400, "INVALID_COMPANY_PROFILE"), t)
		).toEqual({ country: undefined, message: "settings.profile.rejected" });
	});

	it("explains a refusal of permission as the alert", () => {
		expect(
			companyProfileRefusal(problem(403, "AUTHORIZATION_DENIED"), t)
		).toEqual({ country: undefined, message: "settings.profile.forbidden" });
	});

	it("asks to try again while access is still being updated", () => {
		expect(
			companyProfileRefusal(problem(503, "DECISION_ENGINE_STALE"), t)
		).toEqual({
			country: undefined,
			message: "organisation.stillUpdatingWrite",
		});
	});

	it("reads anything else, network failures included, as a failed save", () => {
		expect(companyProfileRefusal(new Error("offline"), t)).toEqual({
			country: undefined,
			message: "settings.profile.saveFailed",
		});
		expect(companyProfileRefusal(problem(404, "COMPANY_NOT_FOUND"), t)).toEqual(
			{ country: undefined, message: "settings.profile.saveFailed" }
		);
	});
});
