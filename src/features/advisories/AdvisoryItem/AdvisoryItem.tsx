import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Disclosure } from "@/components/ui/Disclosure";
import type { Advisory } from "@/features/advisories/api";
import { formatAdvisoryDate } from "@/features/advisories/advisoryScreen";
import { AdvisorySource } from "@/features/advisories/AdvisorySource";

/** How each priority reads at a glance; a priority a newer API adds shows no badge. */
const PRIORITY_TONES = {
	HIGH: "error",
	MEDIUM: "warning",
	LOW: "neutral",
} as const satisfies Record<
	Exclude<Advisory["priority"], "UNKNOWN">,
	BadgeTone
>;

export type AdvisoryItemProps = {
	advisory: Advisory;
};

/**
 * One advisory: its priority, whether it is new since the previous check,
 * the date to act by, and the model's message. The suggested action and the
 * source wait behind Details, so the list reads at a glance. The model's
 * words are plain text, never markup.
 */
export const AdvisoryItem = ({
	advisory,
}: AdvisoryItemProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	const { priority, suggestedAction, regulation } = advisory;
	return (
		<div className="flex flex-col gap-2">
			<div className="flex flex-wrap items-center gap-2">
				{priority !== "UNKNOWN" && (
					<Badge tone={PRIORITY_TONES[priority]}>
						{t(`advisories.priority.${priority}`)}
					</Badge>
				)}
				{advisory.newSincePreviousRun && (
					<Badge tone="success">{t("advisories.item.new")}</Badge>
				)}
				{advisory.actBy !== null && (
					<span className="text-sm text-neutral-800">
						{t("advisories.item.actBy", {
							date: formatAdvisoryDate(advisory.actBy, formattingLocale(i18n)),
						})}
					</span>
				)}
			</div>
			<p className="text-sm break-words whitespace-pre-line text-neutral-900">
				{advisory.message}
			</p>
			{(suggestedAction !== null || regulation !== null) && (
				<Disclosure title={t("advisories.item.details")} variant="inline">
					<div className="flex flex-col gap-3 text-sm text-neutral-800">
						{suggestedAction !== null && (
							<p className="break-words whitespace-pre-line">
								<span className="font-semibold">
									{t("advisories.item.action")}
								</span>{" "}
								{suggestedAction}
							</p>
						)}
						{regulation !== null && (
							<div className="flex flex-col gap-2">
								<span className="font-semibold">
									{t("advisories.source.label")}
								</span>
								<AdvisorySource regulation={regulation} />
							</div>
						)}
					</div>
				</Disclosure>
			)}
		</div>
	);
};
