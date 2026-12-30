import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { Button } from "@/components/ui/Button";
import type {
	ConstraintTypeOption,
	DepartmentConstraint,
} from "@/features/scheduling/constraints/api";
import { staffingOrderRefusal } from "@/features/scheduling/constraints/constraintRefusal";
import {
	departmentsToOrder,
	orderingDepartmentOf,
	staffingOrderOf,
} from "@/features/scheduling/constraints/staffingOrder";
import { StaffingOrderDialog } from "@/features/scheduling/constraints/StaffingOrderDialog";
import { useConstraintActions } from "@/features/scheduling/constraints/useConstraintActions";
import { departmentScope } from "@/features/workspace/scopes";
import type { ResolvedUnitSelection } from "@/features/workspace/unitSelection";
import { useAccess } from "@/features/workspace/useAccess";

export type StaffingOrderActionProps = {
	companyId: string;
	units: ResolvedUnitSelection;
	/** Every constraint of the list, before any search or filter: an order names them all. */
	constraints: ReadonlyArray<DepartmentConstraint>;
	/** The constraint types (`constraint-options`), which say which are ranked. */
	types: ReadonlyArray<ConstraintTypeOption>;
};

/**
 * The link that opens a department's staffing order, and saving it. While
 * several departments are in view, a line asks to choose one instead, if one
 * the person may update has two rules to put in order. Nothing shows without
 * `constraint:update` at the department or two rules there. A refused save
 * keeps the dialog open over the reloaded list.
 */
export const StaffingOrderAction = ({
	companyId,
	units,
	constraints,
	types,
}: StaffingOrderActionProps): FunctionComponent => {
	const { t } = useTranslation();
	const access = useAccess();
	const { saveStaffingOrder } = useConstraintActions(companyId);
	const [open, setOpen] = useState(false);
	const department = orderingDepartmentOf(units);
	const canUpdateAt = (departmentId: string): boolean =>
		access.can("constraint:update", departmentScope(departmentId));
	if (!department)
		return departmentsToOrder(constraints, types).some(canUpdateAt) ? (
			<p className="text-xs text-neutral-700">
				{t("scheduling.constraints.staffingOrder.chooseDepartment")}
			</p>
		) : null;
	if (!canUpdateAt(department.departmentId)) return null;
	const rules = staffingOrderOf(constraints, types, department.departmentId);
	if (rules.length < 2) return null;

	const close = (): void => {
		saveStaffingOrder.reset();
		setOpen(false);
	};
	return (
		<>
			<Button
				variant="textlink"
				onClick={() => {
					setOpen(true);
				}}
			>
				{t("scheduling.constraints.staffingOrder.title")}
			</Button>
			{open && (
				<StaffingOrderDialog
					rules={rules}
					submitting={saveStaffingOrder.isPending}
					error={
						saveStaffingOrder.error
							? staffingOrderRefusal(saveStaffingOrder.error, t)
							: undefined
					}
					onClose={close}
					onSave={(constraintIds) => {
						saveStaffingOrder.mutate(
							{
								unit: {
									branchId: department.branchId,
									departmentId: department.departmentId,
								},
								constraintIds,
							},
							{ onSuccess: close }
						);
					}}
				/>
			)}
		</>
	);
};
