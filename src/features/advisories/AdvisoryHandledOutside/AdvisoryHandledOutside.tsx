import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { Disclosure } from "@/components/ui/Disclosure";
import { AdvisoryDetails } from "@/features/advisories/AdvisoryDetails";
import type { Advisory } from "@/features/advisories/api";

export type AdvisoryHandledOutsideProps = {
	/** Findings the product holds no rule for. */
	advisories: ReadonlyArray<Advisory>;
};

/**
 * Everything the product cannot act on, as one folded line with its count;
 * opened, each finding's headline (or an older one's message), as plain
 * text, with its action and source behind Details.
 */
export const AdvisoryHandledOutside = ({
	advisories,
}: AdvisoryHandledOutsideProps): FunctionComponent => {
	const { t } = useTranslation();
	return (
		<Disclosure
			title={t("advisories.handledOutside.title", {
				count: advisories.length,
			})}
		>
			<ul className="flex flex-col gap-3 text-sm text-neutral-800">
				{advisories.map((advisory) => (
					<li
						key={advisory.advisoryId}
						className="flex flex-col gap-1 break-words"
					>
						{advisory.headline ?? advisory.message}
						<AdvisoryDetails advisory={advisory} />
					</li>
				))}
			</ul>
		</Disclosure>
	);
};
