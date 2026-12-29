import {
	useMutation,
	useQueryClient,
	type UseMutationResult,
} from "@tanstack/react-query";
import type { DepartmentPath } from "@/common/companyPath";
import {
	createConstraint,
	deleteConstraint,
	saveStaffingOrder,
	updateConstraint,
	type ConstraintBody,
	type DepartmentConstraint,
} from "@/features/scheduling/constraints/api";
import { SCHEDULING_QUERY_ROOT } from "@/features/scheduling/paths";

type Saved = { unit: DepartmentPath; body: ConstraintBody };
type Replaced = Saved & { constraintId: string };
type Removed = { unit: DepartmentPath; constraintId: string };
type Ordered = { unit: DepartmentPath; constraintIds: Array<string> };

export type ConstraintActions = {
	createConstraint: UseMutationResult<DepartmentConstraint, Error, Saved>;
	updateConstraint: UseMutationResult<DepartmentConstraint, Error, Replaced>;
	deleteConstraint: UseMutationResult<void, Error, Removed>;
	saveStaffingOrder: UseMutationResult<
		Array<DepartmentConstraint>,
		Error,
		Ordered
	>;
};

/**
 * Adding, replacing and deleting a Department's live constraints, and saving
 * their staffing order. A live constraint appears in every draft of its
 * Department, so each success reloads every scheduling query of the company.
 * A refused order reloads them too: it usually means the list on screen is
 * out of date, and saving from the old list would be refused again.
 */
export const useConstraintActions = (companyId: string): ConstraintActions => {
	const client = useQueryClient();
	const reload = (): Promise<void> =>
		client.invalidateQueries({
			queryKey: [SCHEDULING_QUERY_ROOT, companyId],
		});
	return {
		createConstraint: useMutation({
			meta: { successMessage: "scheduling.constraints.added" },
			mutationFn: ({ unit, body }: Saved) =>
				createConstraint(companyId, unit, body),
			onSuccess: reload,
		}),
		updateConstraint: useMutation({
			meta: { successMessage: "scheduling.constraints.edited" },
			mutationFn: ({ unit, constraintId, body }: Replaced) =>
				updateConstraint(companyId, unit, constraintId, body),
			onSuccess: reload,
		}),
		deleteConstraint: useMutation({
			meta: { successMessage: "scheduling.constraints.deleted" },
			mutationFn: ({ unit, constraintId }: Removed) =>
				deleteConstraint(companyId, unit, constraintId),
			onSuccess: reload,
		}),
		saveStaffingOrder: useMutation({
			meta: { successMessage: "scheduling.constraints.staffingOrder.saved" },
			mutationFn: ({ unit, constraintIds }: Ordered) =>
				saveStaffingOrder(companyId, unit, constraintIds),
			onSettled: reload,
		}),
	};
};
