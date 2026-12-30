import { useId } from "react";
import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { Badge } from "@/components/ui/Badge";
import type { Advisory } from "@/features/advisories/api";
import {
	comingUpDateOf,
	formatAdvisoryDate,
} from "@/features/advisories/advisoryScreen";
import { AdvisoryDetails } from "@/features/advisories/AdvisoryDetails";
import { statusTagOf } from "@/features/advisories/regulationWords";

export type AdvisoryComingUpListProps = {
	/** Changes still to come, soonest first. */
	advisories: ReadonlyArray<Advisory>;
};

/**
 * What is changing and when, soonest first: the day it applies, the
 * headline, whether its regulation is only announced or proposed, the law's
 * figure when there is one, and the action and source behind Details, as on
 * the cards. The model's words are plain text, never markup.
 */
export const AdvisoryComingUpList = ({
	advisories,
}: AdvisoryComingUpListProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	const language = formattingLocale(i18n);
	const headingId = useId();
	return (
		<section aria-labelledby={headingId}>
			<h2 className="text-lg font-semibold text-neutral-900" id={headingId}>
				{t("advisories.comingUp.title")}
			</h2>
			<ul className="mt-2 flex flex-col divide-y divide-neutral-300">
				{advisories.map((advisory) => {
					const date = comingUpDateOf(advisory);
					const statusTag = statusTagOf(advisory.regulation, t);
					return (
						<li
							key={advisory.advisoryId}
							className="flex flex-wrap gap-x-6 gap-y-1 py-4"
						>
							{date !== null && (
								<p className="w-28 shrink-0 text-sm font-semibold text-neutral-900">
									{formatAdvisoryDate(date, language)}
								</p>
							)}
							<div className="flex min-w-0 flex-[1_1_14rem] flex-col gap-1 text-sm">
								<div className="flex flex-wrap items-center gap-2">
									<span className="min-w-0 break-words text-neutral-900">
										{advisory.headline ?? advisory.message}
									</span>
									{statusTag !== undefined && (
										<Badge compact>{statusTag}</Badge>
									)}
								</div>
								{advisory.law !== null && (
									<span className="break-words text-neutral-700">
										{advisory.law}
									</span>
								)}
								<AdvisoryDetails advisory={advisory} />
							</div>
						</li>
					);
				})}
			</ul>
		</section>
	);
};
