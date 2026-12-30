import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { Button } from "@/components/ui/Button";
import { Disclosure } from "@/components/ui/Disclosure";
import { affectedShiftsOf } from "@/features/advisories/affectedShifts";
import type { AdvisoryComparison } from "@/features/advisories/api";

export type AdvisoryAffectedShiftsProps = {
	comparison: AdvisoryComparison;
};

/**
 * The shifts a comparison is about, folded: each one's name, its department
 * when they differ and its length, as a link that opens the shift. The API
 * lists the first 50, so any beyond them are counted at the end. Nothing for
 * a comparison with no shift that differs.
 */
export const AdvisoryAffectedShifts = ({
	comparison,
}: AdvisoryAffectedShiftsProps): FunctionComponent => {
	const { t } = useTranslation();
	const shifts = affectedShiftsOf(comparison, t);
	const unlisted = comparison.affected - shifts.length;
	if (shifts.length === 0) return null;
	return (
		<Disclosure title={t("advisories.comparisons.shifts")} variant="inline">
			<ul className="flex flex-col gap-2 text-sm text-neutral-800">
				{shifts.map((shift) => (
					<li key={shift.key} className="break-words">
						{shift.link ? (
							<Button
								{...shift.link}
								className="text-left whitespace-normal"
								variant="textlink"
							>
								{shift.label}
							</Button>
						) : (
							shift.label
						)}
					</li>
				))}
				{unlisted > 0 && (
					<li>{t("advisories.comparisons.moreShifts", { count: unlisted })}</li>
				)}
			</ul>
		</Disclosure>
	);
};
