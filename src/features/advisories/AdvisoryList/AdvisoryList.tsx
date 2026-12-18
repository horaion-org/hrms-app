import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { ExpandableList } from "@/components/ui/ExpandableList";
import type { Advisory } from "@/features/advisories/api";
import { advisoryGroupsOf } from "@/features/advisories/advisoryScreen";
import { AdvisoryItem } from "@/features/advisories/AdvisoryItem";

export type AdvisoryListProps = {
	advisories: ReadonlyArray<Advisory>;
};

/**
 * The advisories grouped by type (discrepancies, upcoming changes, for your
 * awareness), each heading with its count; a group shows its first five
 * before offering the rest.
 */
export const AdvisoryList = ({
	advisories,
}: AdvisoryListProps): FunctionComponent => {
	const { t } = useTranslation();
	return (
		<div className="flex flex-col gap-8">
			{advisoryGroupsOf(advisories).map((group) => (
				<section key={group.type}>
					<h2 className="text-lg font-semibold text-neutral-900">
						{t(`advisories.groups.${group.type}`)}{" "}
						<span className="font-normal text-neutral-700">
							{group.advisories.length}
						</span>
					</h2>
					<ExpandableList
						itemClassName="py-4"
						items={group.advisories}
						keyOf={(advisory) => advisory.advisoryId}
						listClassName="mt-2 flex flex-col divide-y divide-neutral-300"
						renderItem={(advisory) => <AdvisoryItem advisory={advisory} />}
					/>
				</section>
			))}
		</div>
	);
};
