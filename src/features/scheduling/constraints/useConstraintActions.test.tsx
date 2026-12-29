import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import {
	envelope,
	problemReply,
	stubApi,
	type StubReply,
} from "@/common/testing/stubApi";
import type { FunctionComponent } from "@/common/types";
import {
	companyConstraintsKey,
	constraintsKey,
} from "@/features/scheduling/constraints/api";
import { useConstraintActions } from "@/features/scheduling/constraints/useConstraintActions";

const STAFFING_ORDER =
	"/api/v1/companies/c-1/branches/b-1/departments/d-1/constraints/staffing-order";
const ORDER = {
	unit: { branchId: "b-1", departmentId: "d-1" },
	constraintIds: ["opening-cover", "morning-cover"],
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

it.each<[string, StubReply]>([
	["saved", { status: 200, body: envelope([]) }],
	["refused", problemReply(400, "INVALID_STAFFING_ORDER")],
])(
	"reloads this company's constraint lists once a staffing order is %s",
	async (_outcome, reply) => {
		stubApi({ [`PUT ${STAFFING_ORDER}`]: reply });
		const client = new QueryClient({
			defaultOptions: { mutations: { retry: false } },
		});
		const reloaded = [
			constraintsKey("c-1", "d-1"),
			companyConstraintsKey("c-1"),
		];
		const otherCompany = constraintsKey("c-2", "d-1");
		for (const key of [...reloaded, otherCompany]) client.setQueryData(key, []);
		const wrapper = ({
			children,
		}: {
			children: ReactNode;
		}): FunctionComponent => (
			<QueryClientProvider client={client}>{children}</QueryClientProvider>
		);
		const { result } = renderHook(() => useConstraintActions("c-1"), {
			wrapper,
		});

		await act(async () => {
			await result.current.saveStaffingOrder
				.mutateAsync(ORDER)
				.catch(() => undefined);
		});

		for (const key of reloaded)
			expect(client.getQueryState(key)?.isInvalidated).toBe(true);
		expect(client.getQueryState(otherCompany)?.isInvalidated).toBe(false);
	}
);
