import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { envelope, stubApi } from "@/common/testing/stubApi";
import {
	fetchScheduleClearance,
	scheduleClearanceKey,
} from "@/features/scheduling/clearance/api";

const UNIT = { branchId: "b-1", departmentId: "d-1" };
const DAY = {
	membershipId: "m-1",
	memberProfileId: "p-1",
	date: "2026-10-12",
	problems: [
		{
			kind: "REQUIRED_SKILL_EXPIRED",
			skillId: "skill-licence",
			skillName: "Security Officer Licence",
			jobTitleGradeCode: null,
			heldGradeCode: null,
		},
	],
};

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

describe("schedule clearance API", () => {
	it("given_aRoster_when_itsClearanceIsRead_then_asksTheSchedulesOwnRouteAndKeepsItsDays", async () => {
		stubApi({
			"GET /api/v1/companies/c-1/branches/b-1/departments/d-1/schedules/s-1/clearance":
				{ status: 200, body: envelope({ scheduleId: "s-1", days: [DAY] }) },
		});
		await expect(fetchScheduleClearance("c-1", UNIT, "s-1")).resolves.toEqual([
			DAY,
		]);
	});

	it("given_aReasonNewerThanTheApp_when_read_then_itReadsAsUnknown", async () => {
		stubApi({
			"GET /api/v1/companies/c-1/branches/b-1/departments/d-1/schedules/s-1/clearance":
				{
					status: 200,
					body: envelope({
						scheduleId: "s-1",
						days: [
							{ ...DAY, problems: [{ ...DAY.problems[0], kind: "BANNED" }] },
						],
					}),
				},
		});
		const [day] = await fetchScheduleClearance("c-1", UNIT, "s-1");
		expect(day?.problems[0]?.kind).toBe("UNKNOWN");
	});

	it("given_aRun_when_keyed_then_itsRunAndRevisionAreInTheKey", () => {
		expect(scheduleClearanceKey("c-1", "s-1", "run-1", 3)).toEqual([
			"scheduling",
			"c-1",
			"schedules",
			"s-1",
			"clearance",
			"run-1",
			3,
		]);
	});
});
