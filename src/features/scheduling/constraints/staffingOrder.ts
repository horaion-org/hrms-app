import type { MoveDirection } from "@/common/useMovedArrowFocus";
import type {
	ConstraintTypeOption,
	DepartmentConstraint,
} from "@/features/scheduling/constraints/api";
import type { DepartmentChoice } from "@/features/workspace/unitChoices";
import type { ResolvedUnitSelection } from "@/features/workspace/unitSelection";

/*
 * A department's staffing order: which of its staffing constraints asked as
 * a Must is filled first when people are short. Until an order is saved
 * every rank is null and the constraints read by name.
 */

/** Where an unranked constraint sorts: after every ranked one. */
const UNRANKED = Number.MAX_SAFE_INTEGER;

type RankedRow = Pick<DepartmentConstraint, "staffingRank" | "name">;

/** Filled first before filled later, unranked last, then by name. */
export const byStaffingRank = (first: RankedRow, second: RankedRow): number =>
	(first.staffingRank ?? UNRANKED) - (second.staffingRank ?? UNRANKED) ||
	first.name.localeCompare(second.name);

/** Every constraint in one department's staffing order, inactive ones included, first filled first. */
export const staffingOrderOf = (
	constraints: ReadonlyArray<DepartmentConstraint>,
	types: ReadonlyArray<ConstraintTypeOption>,
	departmentId: string
): Array<DepartmentConstraint> => {
	const rankedTypes = types
		.filter((option) => option.staffingRanked)
		.map((option) => option.type);
	return constraints
		.filter(
			(constraint) =>
				constraint.departmentId === departmentId &&
				constraint.requirement === "MUST" &&
				rankedTypes.includes(constraint.type)
		)
		.sort(byStaffingRank);
};

/** The ids of the departments with an order to set: two or more constraints in it. */
export const departmentsToOrder = (
	constraints: ReadonlyArray<DepartmentConstraint>,
	types: ReadonlyArray<ConstraintTypeOption>
): Array<string> => {
	const departmentIds = new Set(
		constraints.flatMap((constraint) => constraint.departmentId ?? [])
	);
	return [...departmentIds].filter(
		(departmentId) =>
			staffingOrderOf(constraints, types, departmentId).length >= 2
	);
};

type PlacedRow = Pick<DepartmentConstraint, "departmentId" | "staffingRank">;

/**
 * A constraint's place in its department's staffing order, from 1; undefined
 * when it is not ranked. Counted from the ranks, which keep a gap where a
 * constraint was deleted.
 */
export const fillPlaceOf = (
	{ departmentId, staffingRank }: PlacedRow,
	constraints: ReadonlyArray<PlacedRow>
): number | undefined => {
	if (staffingRank === null) return undefined;
	const filledBefore = constraints.filter(
		(other) =>
			other.departmentId === departmentId &&
			other.staffingRank !== null &&
			other.staffingRank < staffingRank
	);
	return filledBefore.length + 1;
};

/** The ids with one of them moved one place; null when it cannot move that way (it is first or last, or not listed). */
export const movedOnePlace = (
	ids: ReadonlyArray<string>,
	id: string,
	direction: MoveDirection
): Array<string> | null => {
	const from = ids.indexOf(id);
	const to = direction === "up" ? from - 1 : from + 1;
	if (from < 0 || to < 0 || to >= ids.length) return null;
	const others = ids.filter((each) => each !== id);
	return [...others.slice(0, to), id, ...others.slice(to)];
};

/** The constraints in the order chosen so far; one added since joins at the bottom, one deleted since is gone. */
export const inChosenOrder = <Row extends { constraintId: string }>(
	constraints: ReadonlyArray<Row>,
	chosenIds: ReadonlyArray<string>
): Array<Row> => [
	...chosenIds.flatMap((id) =>
		constraints.filter((constraint) => constraint.constraintId === id)
	),
	...constraints.filter(
		(constraint) => !chosenIds.includes(constraint.constraintId)
	),
];

/** The department whose order is set: the one chosen, or the only one in reach, which no filter offers to choose. */
export const orderingDepartmentOf = ({
	department,
	departments,
}: Pick<ResolvedUnitSelection, "department" | "departments">):
	DepartmentChoice | undefined =>
	department ?? (departments.length === 1 ? departments[0] : undefined);
