import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import type { FunctionComponent } from "@/common/types";
import { problemReply, stubApi } from "@/common/testing/stubApi";
import { daysOverHeadcountLimitsQuery } from "@/features/leave/leaveHeadcountLimitDays";
import { leaveHeadcountLimitsQuery } from "@/features/leaveHeadcountLimits/api";
import { LEAVE_HEADCOUNT_LIMITS_FIXTURE } from "@/features/leaveHeadcountLimits/fixtures";
import {
	useLeaveHeadcountLimitActions,
	type LeaveHeadcountLimitActions,
} from "@/features/leaveHeadcountLimits/useLeaveHeadcountLimitActions";

const LIMIT = "/api/v1/companies/c-1/leave-headcount-limits/lhl-cook";
const PERIOD = {
	leaveType: "ANNUAL",
	startDate: "2027-01-01",
	endDate: "2028-01-01",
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

const setUp = (): {
	invalidated: (key: ReadonlyArray<unknown>) => boolean | undefined;
	actions: () => LeaveHeadcountLimitActions;
} => {
	const client = new QueryClient({
		defaultOptions: { mutations: { retry: false } },
	});
	for (const companyId of ["c-1", "c-2"]) {
		client.setQueryData(
			leaveHeadcountLimitsQuery(companyId).queryKey,
			LEAVE_HEADCOUNT_LIMITS_FIXTURE
		);
		client.setQueryData(
			daysOverHeadcountLimitsQuery(companyId, PERIOD).queryKey,
			[]
		);
	}
	const wrapper = ({
		children,
	}: {
		children: ReactNode;
	}): FunctionComponent => (
		<QueryClientProvider client={client}>{children}</QueryClientProvider>
	);
	const { result } = renderHook(() => useLeaveHeadcountLimitActions("c-1"), {
		wrapper,
	});
	return {
		invalidated: (key) => client.getQueryState(key)?.isInvalidated,
		actions: () => result.current,
	};
};

it("reloads the limits and the apply form's full days after a delete, this company's only", async () => {
	stubApi({ [`DELETE ${LIMIT}`]: { status: 204 } });
	const { invalidated, actions } = setUp();

	await act(() => actions().deleteLeaveHeadcountLimit.mutateAsync("lhl-cook"));

	expect(invalidated(leaveHeadcountLimitsQuery("c-1").queryKey)).toBe(true);
	expect(
		invalidated(daysOverHeadcountLimitsQuery("c-1", PERIOD).queryKey)
	).toBe(true);
	expect(invalidated(leaveHeadcountLimitsQuery("c-2").queryKey)).toBe(false);
	expect(
		invalidated(daysOverHeadcountLimitsQuery("c-2", PERIOD).queryKey)
	).toBe(false);
});

it("reloads the limits after a refused delete, so a limit already gone leaves the list", async () => {
	stubApi({
		[`DELETE ${LIMIT}`]: problemReply(404, "LEAVE_HEADCOUNT_LIMIT_NOT_FOUND"),
	});
	const { invalidated, actions } = setUp();

	await act(async () => {
		await actions()
			.deleteLeaveHeadcountLimit.mutateAsync("lhl-cook")
			.catch(() => undefined);
	});

	expect(invalidated(leaveHeadcountLimitsQuery("c-1").queryKey)).toBe(true);
});
