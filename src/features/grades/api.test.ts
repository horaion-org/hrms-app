import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { ApiProblemError } from "@/common/problem";
import { envelope, problemReply, stubApi } from "@/common/testing/stubApi";
import {
	addMemberGrade,
	createGrade,
	fetchGrades,
	fetchMemberGrades,
	removeMemberGrade,
	reorderGrades,
	updateGrade,
} from "@/features/grades/api";
import {
	gradeFixture,
	gradeLadderFixture,
	memberGradeFixture,
} from "@/features/grades/fixtures";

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

describe("grade ladder client", () => {
	it("reads the ladder, and a status newer than the app as unknown", async () => {
		stubApi({
			"GET /api/v1/companies/c-1/grades": {
				status: 200,
				body: envelope([
					...gradeLadderFixture(),
					{ ...gradeFixture({ gradeId: "grade-x" }), status: "ARCHIVED" },
				]),
			},
		});
		const grades = await fetchGrades("c-1");
		expect(grades.map((grade) => grade.code)).toEqual([
			"SO",
			"SSO",
			"SS",
			"SSS",
			"CSO",
			"SO",
		]);
		expect(grades[5]?.status).toBe("UNKNOWN");
	});

	it("creates, updates and reorders grades", async () => {
		const body = {
			code: "SO",
			name: "Security Officer",
			monthsInGradeBelow: null,
		};
		const calls = stubApi({
			"POST /api/v1/companies/c-1/grades": {
				status: 201,
				body: envelope(gradeFixture()),
			},
			"PUT /api/v1/companies/c-1/grades/grade-so": {
				status: 200,
				body: envelope(gradeFixture({ status: "INACTIVE" })),
			},
			"PUT /api/v1/companies/c-1/grades/order": {
				status: 200,
				body: envelope(gradeLadderFixture()),
			},
		});
		await createGrade("c-1", body);
		await expect(
			updateGrade("c-1", "grade-so", { ...body, status: "INACTIVE" })
		).resolves.toMatchObject({ status: "INACTIVE" });
		await reorderGrades("c-1", ["grade-sso", "grade-so"]);
		expect(calls.map((call) => call.method)).toEqual(["POST", "PUT", "PUT"]);
		expect(calls[0]?.body).toEqual(body);
		expect(calls[1]?.body).toEqual({ ...body, status: "INACTIVE" });
		expect(calls[2]?.body).toEqual({ gradeIds: ["grade-sso", "grade-so"] });
	});

	it("passes a refusal through with its code", async () => {
		stubApi({
			"POST /api/v1/companies/c-1/grades": problemReply(
				409,
				"GRADE_CODE_CONFLICT"
			),
		});
		const refusal = await createGrade("c-1", {
			code: "SO",
			name: "Security Officer",
			monthsInGradeBelow: null,
		}).catch((error: unknown) => error);
		expect(refusal).toBeInstanceOf(ApiProblemError);
		expect((refusal as ApiProblemError).errorCode).toBe("GRADE_CODE_CONFLICT");
	});
});

describe("a person's grades client", () => {
	it("reads, adds and removes a person's grades", async () => {
		const calls = stubApi({
			"GET /api/v1/companies/c-1/member-profiles/m-1/grades": {
				status: 200,
				body: envelope([memberGradeFixture()]),
			},
			"POST /api/v1/companies/c-1/member-profiles/m-1/grades": {
				status: 201,
				body: envelope(memberGradeFixture()),
			},
			"DELETE /api/v1/companies/c-1/member-profiles/m-1/grades/member-grade-1":
				{ status: 204 },
		});
		await expect(fetchMemberGrades("c-1", "m-1")).resolves.toEqual([
			memberGradeFixture(),
		]);
		await addMemberGrade("c-1", "m-1", {
			gradeId: "grade-so",
			effectiveFrom: "2026-09-01",
		});
		await removeMemberGrade("c-1", "m-1", "member-grade-1");
		expect(calls.map((call) => call.method)).toEqual(["GET", "POST", "DELETE"]);
		expect(calls[1]?.body).toEqual({
			gradeId: "grade-so",
			effectiveFrom: "2026-09-01",
		});
	});

	it("passes a taken date through with its code", async () => {
		stubApi({
			"POST /api/v1/companies/c-1/member-profiles/m-1/grades": problemReply(
				409,
				"MEMBER_GRADE_DATE_TAKEN"
			),
		});
		const refusal = await addMemberGrade("c-1", "m-1", {
			gradeId: "grade-so",
			effectiveFrom: "2026-09-01",
		}).catch((error: unknown) => error);
		expect((refusal as ApiProblemError).errorCode).toBe(
			"MEMBER_GRADE_DATE_TAKEN"
		);
	});
});
