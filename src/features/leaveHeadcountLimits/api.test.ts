import { skipToken } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { envelope, stubApi } from "@/common/testing/stubApi";
import {
	createLeaveHeadcountLimit,
	deleteLeaveHeadcountLimit,
	fetchLeaveHeadcountLimits,
	leaveHeadcountLimitsQuery,
	updateLeaveHeadcountLimit,
	type LeaveHeadcountLimitBody,
} from "@/features/leaveHeadcountLimits/api";
import {
	LEAVE_HEADCOUNT_LIMITS_FIXTURE,
	leaveHeadcountLimitFixture,
} from "@/features/leaveHeadcountLimits/fixtures";

const LIMITS = "/api/v1/companies/c-1/leave-headcount-limits";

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

describe("leave headcount limits client", () => {
	it("reads the limits with the leave types and job titles to choose from", async () => {
		// The API names a reached job title's Branch too; the app has no use for it.
		const [company, cook, christmas] = LEAVE_HEADCOUNT_LIMITS_FIXTURE.limits;
		const cookWithBranch = {
			...cook!,
			appliesToJobTitles: cook!.appliesToJobTitles.map((title) => ({
				...title,
				branchId: "b-orchard",
				branchName: "Orchard",
			})),
		};
		stubApi({
			[`GET ${LIMITS}`]: {
				status: 200,
				body: envelope({
					...LEAVE_HEADCOUNT_LIMITS_FIXTURE,
					limits: [company, cookWithBranch, christmas],
				}),
			},
		});
		expect(await fetchLeaveHeadcountLimits("c-1")).toEqual(
			LEAVE_HEADCOUNT_LIMITS_FIXTURE
		);
	});

	it("reads an action newer than the app as unknown, a missing edit right as no, and missing job titles as none", async () => {
		const newer: Record<string, unknown> = {
			...leaveHeadcountLimitFixture(),
			actionWhenLimitReached: "ASK_TWICE",
		};
		delete newer["canEdit"];
		stubApi({
			[`GET ${LIMITS}`]: {
				status: 200,
				body: envelope({ limits: [newer], leaveTypeOptions: [] }),
			},
		});
		const answer = await fetchLeaveHeadcountLimits("c-1");
		expect(answer.jobTitleOptions).toEqual([]);
		expect(answer.limits[0]).toMatchObject({
			actionWhenLimitReached: "UNKNOWN",
			canEdit: false,
		});
	});

	it("adds, replaces and deletes with the bodies the API takes", async () => {
		const answer = envelope(leaveHeadcountLimitFixture());
		const calls = stubApi({
			[`POST ${LIMITS}`]: { status: 201, body: answer },
			[`PUT ${LIMITS}/lhl-company`]: { status: 200, body: answer },
			[`DELETE ${LIMITS}/lhl-company`]: { status: 204 },
		});
		const body: LeaveHeadcountLimitBody = {
			maxPeopleOnLeave: 2,
			appliesToBranchIds: [],
			appliesToDepartmentIds: [],
			appliesToJobTitleIds: ["jt-cook"],
			periodStartDate: null,
			periodEndDate: null,
			repeatsEveryYear: false,
			countedLeaveTypeIds: ["lt-annual"],
			actionWhenLimitReached: "BLOCK_REQUEST",
		};
		await createLeaveHeadcountLimit("c-1", body);
		await updateLeaveHeadcountLimit("c-1", "lhl-company", body);
		await deleteLeaveHeadcountLimit("c-1", "lhl-company");
		expect(calls.map((call) => [call.method, call.body])).toEqual([
			["POST", body],
			["PUT", body],
			["DELETE", undefined],
		]);
	});

	it("asks for nothing when the reader may not see limits", () => {
		expect(leaveHeadcountLimitsQuery("c-1", false).queryFn).toBe(skipToken);
	});
});
