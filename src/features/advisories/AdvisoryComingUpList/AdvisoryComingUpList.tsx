import { useId } from "react";
import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import type { Advisory } from "@/features/advisories/api";
import {
	comingUpDateOf,
	formatAdvisoryDate,
} from "@/features/advisories/advisoryScreen";

export type AdvisoryComingUpListProps = {
	/** Changes still to come, soonest first. */
	advisories: ReadonlyArray<Advisory>;
};

/**
 * What is changing and when, soonest first: the day it applies, the
 * headline, and the law's figure when there is one. The model's words are
 * plain text, never markup.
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
							<p className="flex min-w-0 flex-[1_1_14rem] flex-col text-sm">
								<span className="break-words text-neutral-900">
									{advisory.headline ?? advisory.message}
								</span>
								{advisory.law !== null && (
									<span className="break-words text-neutral-700">
										{advisory.law}
									</span>
								)}
							</p>
						</li>
					);
				})}
			</ul>
		</section>
	);
};
