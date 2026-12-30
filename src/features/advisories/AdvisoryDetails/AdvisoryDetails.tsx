import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { Disclosure } from "@/components/ui/Disclosure";
import { AdvisorySource } from "@/features/advisories/AdvisorySource";
import type { Advisory } from "@/features/advisories/api";

export type AdvisoryDetailsProps = {
	advisory: Pick<Advisory, "suggestedAction" | "regulation">;
};

/**
 * What an advisory rests on, folded so the page reads at a glance: the
 * suggested action, then the source and its quoted sentence. Nothing when it
 * has neither. The model's words are plain text, never markup.
 */
export const AdvisoryDetails = ({
	advisory: { suggestedAction, regulation },
}: AdvisoryDetailsProps): FunctionComponent => {
	const { t } = useTranslation();
	if (suggestedAction === null && regulation === null) return null;
	return (
		<Disclosure title={t("advisories.item.details")} variant="inline">
			<div className="flex flex-col gap-3 text-sm text-neutral-800">
				{suggestedAction !== null && (
					<p className="break-words whitespace-pre-line">
						<span className="font-semibold">{t("advisories.item.action")}</span>{" "}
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
	);
};
