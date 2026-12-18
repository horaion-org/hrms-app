import type {
	ConstraintCategory,
	DepartmentConstraint,
} from "@/features/scheduling/constraints/api";

/*
 * Which dialog the Constraints tab shows: the one a person opened, or the
 * edit dialog of a constraint the URL names (a link from an advisory).
 */

/**
 * The add dialog with the department chosen so far, the edit dialog with its
 * constraint (and the company constraint a replacement stands in for), or
 * the dialog making a company constraint stricter in the chosen department.
 */
export type ConstraintsTabDialog =
	| { kind: "add"; departmentId: string; startAt?: ConstraintCategory }
	| {
			kind: "edit";
			constraint: DepartmentConstraint;
			replacing?: DepartmentConstraint;
	  }
	| { kind: "replace"; replacing: DepartmentConstraint };

/** The edit dialog of a constraint: a replacement is edited against the company constraint it replaces. */
export const editDialogOf = (
	constraint: DepartmentConstraint,
	items: ReadonlyArray<DepartmentConstraint>
): ConstraintsTabDialog => ({
	kind: "edit",
	constraint,
	replacing: constraint.overridesConstraintId
		? items.find((row) => row.constraintId === constraint.overridesConstraintId)
		: undefined,
});

/**
 * The edit dialog of the constraint the URL names, opened as its Edit would:
 * only a department's own constraint the person may edit, once listed. None
 * for an id the list does not hold.
 */
export const linkedEditDialogOf = (
	items: ReadonlyArray<DepartmentConstraint>,
	openRuleId: string | undefined,
	canEdit: (constraint: DepartmentConstraint) => boolean
): ConstraintsTabDialog | undefined => {
	if (openRuleId === undefined) return undefined;
	const linked = items.find(
		(constraint) =>
			constraint.constraintId === openRuleId &&
			constraint.level !== "COMPANY" &&
			canEdit(constraint)
	);
	return linked && editDialogOf(linked, items);
};
