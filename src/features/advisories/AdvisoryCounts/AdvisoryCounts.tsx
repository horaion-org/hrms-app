import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { KeyFigure } from "@/components/ui/KeyFigure";
import type { StandingCounts } from "@/features/advisories/advisoryScreen";

export type AdvisoryCountsProps = {
	counts: StandingCounts;
};

/**
 * How the company stands, in three numbers: what is to fix, what is coming
 * up, and how many rules match the law. To fix draws attention while it is
 * above zero; at zero it is drawn quietly, as Home's tiles are.
 */
export const AdvisoryCounts = ({
	counts,
}: AdvisoryCountsProps): FunctionComponent => {
	const { t } = useTranslation();
	return (
		<div
			aria-label={t("advisories.counts.label")}
			className="grid grid-cols-3 gap-3"
			role="group"
		>
			<KeyFigure
				label={t("advisories.counts.toFix")}
				tone={counts.toFix > 0 ? "warning" : "quiet"}
				value={String(counts.toFix)}
			/>
			<KeyFigure
				label={t("advisories.counts.comingUp")}
				value={String(counts.comingUp)}
			/>
			<KeyFigure
				label={t("advisories.counts.matches")}
				value={String(counts.matches)}
			/>
		</div>
	);
};
