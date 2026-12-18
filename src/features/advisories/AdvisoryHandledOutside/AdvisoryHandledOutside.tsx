import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { Disclosure } from "@/components/ui/Disclosure";
import type { Advisory } from "@/features/advisories/api";

export type AdvisoryHandledOutsideProps = {
	/** Findings the product holds no rule for. */
	advisories: ReadonlyArray<Advisory>;
};

/**
 * Everything the product cannot act on, as one folded line with its count;
 * opened, each finding's headline (or an older one's message), as plain
 * text.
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
			<ul className="flex flex-col gap-2 text-sm text-neutral-800">
				{advisories.map((advisory) => (
					<li key={advisory.advisoryId} className="break-words">
						{advisory.headline ?? advisory.message}
					</li>
				))}
			</ul>
		</Disclosure>
	);
};
