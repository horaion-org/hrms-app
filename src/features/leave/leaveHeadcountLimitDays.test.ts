import { QueryClient, skipToken } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { envelope, stubApi } from "@/common/testing/stubApi";
import {
	dayOverHeadcountLimitFixture,
	requestHeadcountLimitDayFixture,
} from "@/features/leave/fixtures";
import {
	daysOverHeadcountLimitsQuery,
	requestHeadcountLimitDaysQuery,
} from "@/features/leave/leaveHeadcountLimitDays";

const COMPANY = "/api/v1/companies/c-1";
const PERIOD = {
	leaveType: "ANNUAL",
	startDate: "2027-01-01",
	endDate: "2028-01-01",
};
const client = new QueryClient();

beforeEach(() => {
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
});
afterEach(() => {
	client.clear();
	resetApiClient();
	vi.unstubAllGlobals();
});

describe("daysOverHeadcountLimitsQuery", () => {
	it("reads the caller's own full days for a leave type and period", async () => {
		const day = dayOverHeadcountLimitFixture({ date: "2027-02-13" });
		const calls = stubApi({
			[`GET ${COMPANY}/me/leave-requests/days-over-headcount-limits`]: {
				status: 200,
				body: envelope({ days: [day] }),
			},
		});
		expect(
			await client.fetchQuery(daysOverHeadcountLimitsQuery("c-1", PERIOD))
		).toEqual([day]);
		expect(Object.fromEntries(new URLSearchParams(calls[0]?.search))).toEqual(
			PERIOD
		);
	});

	it("reads a member's full days on their path, an action newer than the app as unknown", async () => {
		stubApi({
			[`GET ${COMPANY}/member-profiles/m-1/leave-requests/days-over-headcount-limits`]:
				{
					status: 200,
					body: envelope({
						days: [
							{
								...dayOverHeadcountLimitFixture({ date: "2027-02-13" }),
								action: "ASK_TWICE",
							},
						],
					}),
				},
		});
		const days = await client.fetchQuery(
			daysOverHeadcountLimitsQuery("c-1", PERIOD, "m-1")
		);
		expect(days[0]?.action).toBe("UNKNOWN");
	});

	it("asks for nothing when not allowed", () => {
		expect(
			daysOverHeadcountLimitsQuery("c-1", PERIOD, undefined, false).queryFn
		).toBe(skipToken);
	});
});

describe("requestHeadcountLimitDaysQuery", () => {
	it("reads a pending request's days against its limits", async () => {
		const day = requestHeadcountLimitDayFixture({ date: "2027-02-13" });
		stubApi({
			[`GET ${COMPANY}/member-profiles/m-1/leave-requests/leave-1/headcount-limit-days`]:
				{ status: 200, body: envelope([day]) },
		});
		expect(
			await client.fetchQuery(
				requestHeadcountLimitDaysQuery("c-1", "m-1", "leave-1")
			)
		).toEqual([day]);
	});

	it("asks for nothing when not allowed", () => {
		expect(
			requestHeadcountLimitDaysQuery("c-1", "m-1", "leave-1", false).queryFn
		).toBe(skipToken);
	});
});
