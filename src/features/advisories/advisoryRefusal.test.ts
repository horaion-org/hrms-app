import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { ApiProblemError } from "@/common/problem";
import { advisoryDecisionRefusal } from "@/features/advisories/advisoryRefusal";

/** Echoes the key, so the test sees which copy was chosen. */
const t = ((key: string) => key) as unknown as TFunction;

const problem = (status: number, errorCode: string): ApiProblemError =>
	new ApiProblemError({
		message: "Refused",
		status,
		errorCode,
		fieldErrors: [],
		reason: "http",
	});

describe("advisoryDecisionRefusal", () => {
	it.each([
		[400, "VALIDATION_FAILED", "advisories.decisions.refusals.changed"],
		[
			404,
			"ADVISORY_DECISION_NOT_FOUND",
			"advisories.decisions.refusals.changed",
		],
		[403, "AUTHORIZATION_DENIED", "advisories.decisions.refusals.forbidden"],
		[
			503,
			"DECISION_ENGINE_STALE",
			"advisories.decisions.refusals.stillUpdating",
		],
		[500, "INTERNAL_ERROR", "advisories.decisions.refusals.failed"],
	])("words %s %s", (status, code, copy) => {
		expect(advisoryDecisionRefusal(problem(status, code), t)).toBe(copy);
	});

	it("words a network failure as a plain failure", () => {
		expect(advisoryDecisionRefusal(new TypeError("offline"), t)).toBe(
			"advisories.decisions.refusals.failed"
		);
	});
});
