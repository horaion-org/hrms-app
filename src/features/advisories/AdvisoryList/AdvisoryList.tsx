import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { ExpandableList } from "@/components/ui/ExpandableList";
import type { Advisory } from "@/features/advisories/api";
import type { Decide } from "@/features/advisories/AdvisoryDecisionActions";
import { AdvisoryItem } from "@/features/advisories/AdvisoryItem";

export type AdvisoryListProps = {
	/** The model's findings that are neither a change to come nor handled outside Horaion. */
	advisories: ReadonlyArray<Advisory>;
	/** Absent without `advisory:run`. */
	decide?: Decide;
};

/**
 * Also worth a look: the model's other findings as cards, under a heading
 * with their count, the first five before offering the rest.
 */
export const AdvisoryList = ({
	advisories,
	decide,
}: AdvisoryListProps): FunctionComponent => {
	const { t } = useTranslation();
	const headingId = useId();
	return (
		<section aria-labelledby={headingId}>
			<h2 className="text-lg font-semibold text-neutral-900" id={headingId}>
				{t("advisories.alsoWorthALook")}{" "}
				<span className="font-normal text-neutral-700">
					{advisories.length}
				</span>
			</h2>
			<ExpandableList
				itemClassName="py-4"
				items={advisories}
				keyOf={(advisory) => advisory.advisoryId}
				listClassName="mt-2 flex flex-col divide-y divide-neutral-300"
				renderItem={(advisory) => (
					<AdvisoryItem advisory={advisory} decide={decide} />
				)}
			/>
		</section>
	);
};
