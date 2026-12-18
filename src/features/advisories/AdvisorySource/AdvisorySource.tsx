import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { Quote } from "@/components/ui/Quote";
import type { AdvisoryRegulation } from "@/features/advisories/api";

export type AdvisorySourceProps = {
	regulation: AdvisoryRegulation;
};

/**
 * The regulation an advisory rests on: its title and publisher, a link to
 * the source, and the sentence quoted from it. Everything is shown as text;
 * the link is the only one on the page, https only (`api.ts`), and opens in
 * a new tab that cannot reach back into the app.
 */
export const AdvisorySource = ({
	regulation,
}: AdvisorySourceProps): FunctionComponent => {
	const { t } = useTranslation();
	return (
		<div className="flex flex-col gap-3 text-sm text-neutral-800">
			<p className="break-words">
				{regulation.title} · {regulation.sourcePublisher}
				{regulation.sourceUrl !== null && (
					<>
						{" "}
						<a
							className="text-ink-blue-700 underline underline-offset-4 hover:text-ink-blue-500"
							href={regulation.sourceUrl}
							rel="noopener noreferrer"
							target="_blank"
							aria-label={t("advisories.source.openLabel", {
								title: regulation.title,
							})}
						>
							{t("advisories.source.open")}
						</a>
					</>
				)}
			</p>
			{regulation.quote !== null && (
				<Quote caption={t("advisories.source.quoted")}>
					{regulation.quote}
				</Quote>
			)}
		</div>
	);
};
