import type { TFunction } from "i18next";
import { hoursFromMinutes } from "@/common/timeOfDay";
import type {
	AdvisoryComparison,
	AdvisoryRelatedRule,
} from "@/features/advisories/api";
import {
	figureOf,
	inOneDepartment,
	ruleLink,
	type RuleLink,
} from "@/features/advisories/advisoryScreen";

/** One shift a comparison is about, as its fold lists it. */
export type AffectedShift = {
	key: string;
	/** e.g. "Night · Housekeeping · 12 hours". */
	label: string;
	/** Undefined once the shift no longer exists. */
	link: RuleLink | undefined;
};

/** A shift's name, its department when asked for, and its length when the API sends one. */
const shiftLabelOf = (
	shift: AdvisoryRelatedRule,
	namesDepartment: boolean,
	t: TFunction
): string => {
	if (shift.name === null) return t("advisories.rule.gone");
	return [
		shift.name,
		namesDepartment ? shift.departmentName : null,
		shift.lengthMinutes === null
			? null
			: figureOf(hoursFromMinutes(shift.lengthMinutes), "HOURS", t),
	]
		.filter((part): part is string => Boolean(part))
		.join(" · ");
};

/**
 * The shifts that differ in a comparison, in the API's order: at most 50,
 * while `affected` counts them all. Their department is named only when they
 * are not all in one. None for a comparison that is not about shifts.
 */
export const affectedShiftsOf = (
	comparison: AdvisoryComparison,
	t: TFunction
): Array<AffectedShift> => {
	const shifts = comparison.rules.filter(
		(rule) => rule.kind === "SHIFT" && rule.relation === "DIFFERS"
	);
	const namesDepartment = !inOneDepartment(shifts);
	return shifts.map((shift) => ({
		key: shift.ruleId,
		label: shiftLabelOf(shift, namesDepartment, t),
		link: ruleLink(shift),
	}));
};
