import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { OverflowMenu, OverflowMenuItem } from "@/components/ui/OverflowMenu";
import type { AdvisoryDecisionKind } from "@/features/advisories/api";

/** Decisions, given only to people with `advisory:run`. */
export type Decide = {
	onDecide: (subjectKey: string, decision: AdvisoryDecisionKind) => void;
	/** While a decision is on its way; every menu waits for it. */
	pending: boolean;
};

export type AdvisoryDecisionActionsProps = {
	/** What is being decided, sent back unchanged. */
	subjectKey: string;
	/** The item's name, so each menu is named for its item. */
	name: string;
	decide: Decide;
};

/**
 * One small menu on a thing to fix, named for it: "Not applicable to us"
 * and "Later". Either takes it out of the count to fix and into Decided,
 * where it can be undone.
 */
export const AdvisoryDecisionActions = ({
	subjectKey,
	name,
	decide,
}: AdvisoryDecisionActionsProps): FunctionComponent => {
	const { t } = useTranslation();
	return (
		<OverflowMenu
			disabled={decide.pending}
			label={t("advisories.decisions.menuLabel", { name })}
			variant="icon"
		>
			<OverflowMenuItem
				onClick={() => {
					decide.onDecide(subjectKey, "NOT_APPLICABLE");
				}}
			>
				{t("advisories.decisions.notApplicable")}
			</OverflowMenuItem>
			<OverflowMenuItem
				onClick={() => {
					decide.onDecide(subjectKey, "LATER");
				}}
			>
				{t("advisories.decisions.later")}
			</OverflowMenuItem>
		</OverflowMenu>
	);
};
