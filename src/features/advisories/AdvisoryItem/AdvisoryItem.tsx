import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Disclosure } from "@/components/ui/Disclosure";
import { NOT_TRACKED, type Advisory } from "@/features/advisories/api";
import { formatAdvisoryDate } from "@/features/advisories/advisoryScreen";
import {
	AdvisoryDecisionActions,
	type Decide,
} from "@/features/advisories/AdvisoryDecisionActions";
import { AdvisoryRuleChip } from "@/features/advisories/AdvisoryRuleChip";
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
	/** Absent without `advisory:run`; an advisory from an API without `subjectKey` offers none either. */
	decide?: Decide;
};

/**
 * One advisory: its priority, whether it is new since the previous check,
 * the date to act by, its headline (an advisory saved before headlines shows
 * its message), the company's figure beside the law's, and a chip per
 * company rule it relates to. With no rule related, it says whether the
 * product tracks such a rule at all, and where one is added when it does.
 * The suggested action and the source wait behind Details, so the list
 * reads at a glance. People who may decide can mark it not applicable or
 * for later, from a menu at the right end of its top row. The model's words
 * are plain text, never markup.
 */
export const AdvisoryItem = ({
	advisory,
	decide,
}: AdvisoryItemProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	const {
		priority,
		suggestedAction,
		regulation,
		yours,
		law,
		relatedRules,
		missingRuleType,
	} = advisory;
	const figures = [
		yours !== null && t("advisories.item.yours", { figure: yours }),
		law !== null && t("advisories.item.law", { figure: law }),
	].filter((figure) => figure !== false);
	const title = advisory.headline ?? advisory.message;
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
				{/* The decisions menu ends the top row, at its right on every width. */}
				{decide && advisory.subjectKey !== null && (
					<div className="ml-auto">
						<AdvisoryDecisionActions
							decide={decide}
							name={title ?? ""}
							subjectKey={advisory.subjectKey}
						/>
					</div>
				)}
			</div>
			<p className="text-sm break-words whitespace-pre-line text-neutral-900">
				{title}
			</p>
			{figures.length > 0 && (
				<p className="text-sm break-words text-neutral-800">
					{figures.join(" · ")}
				</p>
			)}
			{relatedRules.length > 0 && (
				<div className="flex flex-wrap gap-2">
					{relatedRules.map((rule, index) => (
						<AdvisoryRuleChip key={`${rule.ruleId}-${index}`} rule={rule} />
					))}
				</div>
			)}
			{relatedRules.length === 0 && missingRuleType === NOT_TRACKED && (
				<p className="text-sm text-neutral-700">
					{t("advisories.item.notTracked")}
				</p>
			)}
			{relatedRules.length === 0 &&
				missingRuleType !== null &&
				missingRuleType !== NOT_TRACKED && (
					<p className="text-sm text-neutral-700">
						{t("advisories.item.noRuleYet")} ·{" "}
						<Button
							search={{ section: "scheduling" }}
							to="/settings"
							variant="textlink"
						>
							{t("advisories.item.openWorkPolicy")}
						</Button>
					</p>
				)}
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
