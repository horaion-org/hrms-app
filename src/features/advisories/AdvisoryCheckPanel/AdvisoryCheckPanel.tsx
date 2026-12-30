import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { Callout } from "@/components/ui/Callout";
import {
	formatCheckDate,
	type CheckLine,
	type ComparedCounts,
	type RunNotice,
} from "@/features/advisories/advisoryScreen";

export type AdvisoryCheckPanelProps = {
	/** When the daily check starts on the viewer's clock, e.g. "6:00 am"; undefined when the API sends none. */
	dailyCheckTime: string | undefined;
	/** The latest daily check; undefined before the first one. */
	checkLine: CheckLine | undefined;
	/** How much the latest succeeded run compared; undefined when not known. */
	comparedCounts: ComparedCounts | undefined;
	/** A check in progress, or why the latest one failed. */
	notice: RunNotice | undefined;
};

/**
 * The line under the advisories' title: that checks run by themselves every
 * day, from when where the API says, and what the latest one found, read as
 * one line ("Checked daily from 6:00 am · Dec 17, no changes"), ended by how
 * many rules were checked against how many regulations when known; then a
 * check in progress or the latest one's failure. Nobody starts a check here.
 */
export const AdvisoryCheckPanel = ({
	dailyCheckTime,
	checkLine,
	comparedCounts,
	notice,
}: AdvisoryCheckPanelProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	const daily =
		dailyCheckTime === undefined
			? t("advisories.check.dailyNoTime")
			: t("advisories.check.daily", { time: dailyCheckTime });
	const latest =
		checkLine === undefined
			? t("advisories.check.never")
			: t(`advisories.check.${checkLine.result}`, {
					date: formatCheckDate(checkLine.checkedOn, formattingLocale(i18n)),
				});
	const compared =
		comparedCounts && t("advisories.check.compared", comparedCounts);
	return (
		<div className="flex flex-col gap-4">
			<p className="text-sm text-neutral-800">
				{[daily, latest, compared].filter(Boolean).join(" · ")}
			</p>
			{notice?.kind === "running" && (
				<Callout tone="neutral">{t("advisories.notice.running")}</Callout>
			)}
			{notice?.kind === "failed" && (
				<Callout tone="warning">
					{t(`advisories.notice.failed.${notice.failure}`)}
				</Callout>
			)}
		</div>
	);
};
