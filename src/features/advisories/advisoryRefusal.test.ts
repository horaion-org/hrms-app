import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { ApiProblemError } from "@/common/problem";
import {
	advisoryDecisionRefusal,
	advisoryRunRefusal,
	isRunAlreadyOpen,
} from "@/features/advisories/advisoryRefusal";

/** Echoes the key, with the count when there is one, so the test sees both. */
const t = ((key: string, values?: { count?: number }) =>
	values?.count === undefined
		? key
		: `${key}:${values.count}`) as unknown as TFunction;

const problem = (
	status: number,
	errorCode: string,
	retryAfterSeconds?: number
): ApiProblemError =>
	new ApiProblemError({
		message: "Refused",
		status,
		errorCode,
		fieldErrors: [],
		retryAfterSeconds,
		reason: "http",
	});

describe("advisoryRunRefusal", () => {
	it.each([
		[409, "COMPANY_INDUSTRY_NOT_SET", "advisories.refusals.industryNotSet"],
		[409, "NO_REGULATIONS_TO_COMPARE", "advisories.refusals.noRegulations"],
		[409, "ADVISORY_RUN_OPEN", "advisories.refusals.runOpen"],
		[503, "ADVISORIES_NOT_CONFIGURED", "advisories.refusals.switchedOff"],
		[403, "AUTHORIZATION_DENIED", "advisories.refusals.forbidden"],
		[503, "DECISION_ENGINE_STALE", "advisories.refusals.stillUpdating"],
		[404, "COMPANY_NOT_FOUND", "advisories.refusals.failed"],
	])("words %s %s", (status, code, copy) => {
		expect(advisoryRunRefusal(problem(status, code), t, false)).toBe(copy);
	});

	it("says how many minutes to wait after a recent check, rounded up", () => {
		expect(advisoryRunRefusal(problem(429, "RATE_LIMITED", 90), t, false)).toBe(
			"advisories.refusals.coolingDown:2"
		);
	});

	it("asks to wait a little when the API names no wait", () => {
		expect(advisoryRunRefusal(problem(429, "RATE_LIMITED"), t, false)).toBe(
			"advisories.refusals.coolingDownSoon"
		);
	});

	it("says research is in progress instead of asking to try tomorrow", () => {
		expect(
			advisoryRunRefusal(problem(409, "NO_REGULATIONS_TO_COMPARE"), t, true)
		).toBe("advisories.empty.researching");
	});

	it("reads a network failure as a failed start", () => {
		expect(advisoryRunRefusal(new Error("offline"), t, false)).toBe(
			"advisories.refusals.failed"
		);
	});
});

describe("isRunAlreadyOpen", () => {
	it("is true only for the open-run conflict", () => {
		expect(isRunAlreadyOpen(problem(409, "ADVISORY_RUN_OPEN"))).toBe(true);
		expect(isRunAlreadyOpen(problem(409, "COMPANY_INDUSTRY_NOT_SET"))).toBe(
			false
		);
		expect(isRunAlreadyOpen(new Error("offline"))).toBe(false);
	});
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
