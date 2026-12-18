import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import {
	formatAdvisoryDate,
	type CheckLine,
	type RunNotice,
} from "@/features/advisories/advisoryScreen";

/** Check now, given only to people who may run a check. */
export type CheckNow = {
	onRun: () => void;
	/** While the start is on its way. */
	starting: boolean;
	/** Why the last press did not start a check, in the app's words. */
	refusal: string | undefined;
};

export type AdvisoryCheckPanelProps = {
	/** The latest daily check; undefined before the first one. */
	checkLine: CheckLine | undefined;
	/** A check in progress, or why the latest one failed. */
	notice: RunNotice | undefined;
	/** Absent without `advisory:run`. */
	checkNow?: CheckNow;
};

/**
 * The strip under the advisories' title: when the company was last checked
 * and what that found, a check in progress or the latest one's failure, and
 * Check now with the reason a press was refused. Check now waits while a
 * check is running.
 */
export const AdvisoryCheckPanel = ({
	checkLine,
	notice,
	checkNow,
}: AdvisoryCheckPanelProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	const dateOf = (value: string): string =>
		formatAdvisoryDate(value, formattingLocale(i18n));
	const line =
		checkLine === undefined
			? t("advisories.check.never")
			: t(`advisories.check.${checkLine.result}`, {
					date: dateOf(checkLine.checkedOn),
					since: checkLine.since === undefined ? "" : dateOf(checkLine.since),
				});
	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<p className="text-sm text-neutral-800">{line}</p>
				{checkNow && (
					<Button
						disabled={checkNow.starting || notice?.kind === "running"}
						loading={checkNow.starting}
						size="sm"
						variant="secondary"
						onClick={checkNow.onRun}
					>
						{t("advisories.run.button")}
					</Button>
				)}
			</div>
			{checkNow?.refusal && (
				<p className="text-sm text-error-700" role="alert">
					{checkNow.refusal}
				</p>
			)}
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
