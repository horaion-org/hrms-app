import {
	useMutation,
	useQueryClient,
	type UseMutationResult,
} from "@tanstack/react-query";
import {
	createLeaveHeadcountLimit,
	deleteLeaveHeadcountLimit,
	leaveHeadcountLimitsKey,
	updateLeaveHeadcountLimit,
	type LeaveHeadcountLimit,
	type LeaveHeadcountLimitBody,
} from "@/features/leaveHeadcountLimits/api";

type Replaced = {
	leaveHeadcountLimitId: string;
	body: LeaveHeadcountLimitBody;
};

export type LeaveHeadcountLimitActions = {
	createLeaveHeadcountLimit: UseMutationResult<
		LeaveHeadcountLimit,
		Error,
		LeaveHeadcountLimitBody
	>;
	updateLeaveHeadcountLimit: UseMutationResult<
		LeaveHeadcountLimit,
		Error,
		Replaced
	>;
	deleteLeaveHeadcountLimit: UseMutationResult<void, Error, string>;
};

/**
 * Adding, replacing and deleting the company's leave headcount limits. The
 * apply form and the approver's dialog mark days by them, so each write
 * reloads the company's limits and leave queries once it settles, a refused
 * one too: it usually means the list on screen is out of date.
 */
export const useLeaveHeadcountLimitActions = (
	companyId: string
): LeaveHeadcountLimitActions => {
	const client = useQueryClient();
	const reload = (): Promise<unknown> =>
		Promise.all([
			client.invalidateQueries({
				queryKey: leaveHeadcountLimitsKey(companyId),
			}),
			client.invalidateQueries({ queryKey: ["leave", companyId] }),
		]);
	return {
		createLeaveHeadcountLimit: useMutation({
			meta: { successMessage: false },
			mutationFn: (body: LeaveHeadcountLimitBody) =>
				createLeaveHeadcountLimit(companyId, body),
			onSettled: reload,
		}),
		updateLeaveHeadcountLimit: useMutation({
			meta: { successMessage: false },
			mutationFn: ({ leaveHeadcountLimitId, body }: Replaced) =>
				updateLeaveHeadcountLimit(companyId, leaveHeadcountLimitId, body),
			onSettled: reload,
		}),
		deleteLeaveHeadcountLimit: useMutation({
			meta: { successMessage: false },
			mutationFn: (leaveHeadcountLimitId: string) =>
				deleteLeaveHeadcountLimit(companyId, leaveHeadcountLimitId),
			onSettled: reload,
		}),
	};
};
