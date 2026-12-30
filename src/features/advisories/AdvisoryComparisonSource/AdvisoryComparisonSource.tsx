import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import type { AdvisoryComparison } from "@/features/advisories/api";

export type AdvisoryComparisonSourceProps = Pick<
	AdvisoryComparison,
	"sourceLabel" | "sourceUrl"
> & {
	/** The rule compared, so each link is named for its row. */
	name: string;
};

/**
 * Where the law's figure in a comparison comes from: its citation, or the
 * word "Source" without one, as a link to the law's public page, opened in a
 * new tab that cannot reach back into the app. A citation without a page is
 * plain text; with neither there is nothing to show.
 */
export const AdvisoryComparisonSource = ({
	name,
	sourceLabel,
	sourceUrl,
}: AdvisoryComparisonSourceProps): FunctionComponent => {
	const { t } = useTranslation();
	if (sourceUrl === null)
		return sourceLabel === null ? null : (
			<span className="text-sm text-neutral-700">{sourceLabel}</span>
		);
	const source = sourceLabel ?? t("advisories.source.label");
	return (
		<a
			aria-label={t("advisories.comparisons.sourceLabel", { source, name })}
			className="text-sm text-ink-blue-700 underline underline-offset-4 hover:text-ink-blue-500"
			href={sourceUrl}
			rel="noopener noreferrer"
			target="_blank"
		>
			{source}
		</a>
	);
};
