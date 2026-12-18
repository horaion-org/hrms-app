import type { Advisories } from "@/features/advisories/api";

/** The law on breaks, as the shift dialog warns with it: a break is due by `hours` into a shift. */
export type BreakLaw = {
	hours: number;
	/** The law's public page, https only; null when the API sends none. */
	sourceUrl: string | null;
};

/**
 * The break comparison's law, or undefined when the company's country has
 * no break figure, or the API sends it in a unit other than hours.
 */
export const breakLawOf = (advisories: Advisories): BreakLaw | undefined => {
	const comparison = advisories.comparisons.find(
		(each) => each.key === "BREAK_DURING_A_SHIFT"
	);
	if (comparison?.unit !== "HOURS") return undefined;
	return { hours: comparison.law, sourceUrl: comparison.sourceUrl };
};
