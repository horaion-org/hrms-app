import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { envelope, stubApi } from "@/common/testing/stubApi";
import type { FunctionComponent } from "@/common/types";
import { storyCompany } from "@/features/people/storyCompany";
import { scheduleClearanceDayFixture } from "@/features/scheduling/clearance/fixtures";
import { notClearedFindings } from "@/features/scheduling/roster/findings/finding";
import { useRosterReads } from "@/features/scheduling/roster/useRosterReads";
import {
	generatedScheduleFixture,
	scheduleAssignmentsFixture,
} from "@/features/scheduling/schedules/fixtures";

const SCHEDULE =
	"/api/v1/companies/c-1/branches/b-1/departments/d-1/schedules/s-1";
const CLEARANCE = `${SCHEDULE}/clearance`;
const UNIT = { branchId: "b-1", departmentId: "d-1" };
const DAY = scheduleClearanceDayFixture();

beforeEach(() => {
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
	// The router scrolls to the top on load, which jsdom does not implement.
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
	resetApiClient();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

/** The roster's reads for schedule s-1's run, holding `permissions` company-wide. */
const readRoster = (
	permissions: Array<string>
): ReturnType<
	typeof renderHook<ReturnType<typeof useRosterReads>, unknown>
> => {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	const wrapper = ({
		children,
	}: {
		children: ReactNode;
	}): FunctionComponent => (
		<QueryClientProvider client={client}>
			{storyCompany(client, "c-1")(
				() => (
					<>{children}</>
				),
				{
					parameters: { permissions },
				} as never
			)}
		</QueryClientProvider>
	);
	return renderHook(
		() =>
			useRosterReads(
				"c-1",
				UNIT,
				"s-1",
				"run-1",
				generatedScheduleFixture({ status: "GENERATED" })
			),
		{ wrapper }
	);
};

describe("useRosterReads", () => {
	it("given_theRosterRead_when_read_then_theNotClearedDaysComeAsFindings", async () => {
		stubApi({
			[`GET ${CLEARANCE}`]: {
				status: 200,
				body: envelope({ scheduleId: "s-1", days: [DAY] }),
			},
		});
		const { result } = readRoster(["schedule:read"]);

		await waitFor(() => {
			expect(result.current.notCleared).toEqual(notClearedFindings([DAY]));
		});
	});

	it("given_scheduleReadWithoutShiftRead_when_read_then_theSitesComeFromTheRosterRows", async () => {
		// Two members' worked days at posts of two sites, the rest as the fixture has them.
		const [first, second, ...rest] = scheduleAssignmentsFixture().filter(
			(row) => row.shift !== null
		);
		const atSite = (
			row: typeof first,
			group: string
		): ReturnType<typeof scheduleAssignmentsFixture>[number] => ({
			...row!,
			shift: { ...row!.shift!, group, postId: `post-${group}` },
		});
		const calls = stubApi({
			[`GET ${SCHEDULE}/assignments`]: {
				status: 200,
				body: envelope([atSite(first, "MBT"), atSite(second, "CBP"), ...rest]),
			},
		});
		const { result } = readRoster(["schedule:read"]);

		await waitFor(() => {
			expect(result.current.siteCount).toBe(2);
		});
		expect(calls.some((call) => call.path.endsWith("/shifts"))).toBe(false);
	});

	it("given_noRosterRead_when_read_then_noneAreAskedOrShown", async () => {
		const calls = stubApi({});
		const { result } = readRoster([]);

		await waitFor(() => {
			expect(result.current.notCleared).toEqual([]);
		});
		expect(calls.some((call) => call.path === CLEARANCE)).toBe(false);
	});
});
