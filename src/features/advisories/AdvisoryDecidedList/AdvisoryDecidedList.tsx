import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { Button } from "@/components/ui/Button";
import { Disclosure } from "@/components/ui/Disclosure";
import type {
	Advisory,
	AdvisoryComparison,
	AdvisoryDecision,
} from "@/features/advisories/api";
import {
	comparisonNameOf,
	decisionWordsOf,
} from "@/features/advisories/advisoryScreen";

/** Undoing a decision, given only to people with `advisory:run`. */
export type Undo = {
	onUndo: (decisionId: string) => void;
	/** While an undo is on its way; every undo waits for it. */
	pending: boolean;
};

export type AdvisoryDecidedListProps = {
	comparisons: ReadonlyArray<AdvisoryComparison>;
	advisories: ReadonlyArray<Advisory>;
	/** Absent without `advisory:run`. */
	undo?: Undo;
};

/** One decided item as the list shows it. */
type DecidedRow = { key: string; name: string; decision: AdvisoryDecision };

/**
 * What was decided as not applicable or for later, as one folded line with
 * its count; opened, each item's name, its decision and Undo, which puts it
 * back where it was.
 */
export const AdvisoryDecidedList = ({
	comparisons,
	advisories,
	undo,
}: AdvisoryDecidedListProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	const rows: Array<DecidedRow> = [
		...comparisons.flatMap((comparison) =>
			comparison.decision === null
				? []
				: [
						{
							key: comparison.subjectKey,
							name: comparisonNameOf(comparison, t),
							decision: comparison.decision,
						},
					]
		),
		...advisories.flatMap((advisory) =>
			advisory.decision === null
				? []
				: [
						{
							key: advisory.advisoryId,
							name: advisory.headline ?? advisory.message ?? "",
							decision: advisory.decision,
						},
					]
		),
	];
	return (
		<Disclosure title={t("advisories.decided.title", { count: rows.length })}>
			<ul className="flex flex-col divide-y divide-neutral-300">
				{rows.map((row) => (
					<li
						key={row.key}
						className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm"
					>
						<p className="flex min-w-0 flex-col">
							<span className="break-words text-neutral-900">{row.name}</span>
							<span className="text-neutral-700">
								{decisionWordsOf(row.decision, t, formattingLocale(i18n))}
							</span>
						</p>
						{undo && (
							<Button
								disabled={undo.pending}
								variant="textlink"
								aria-label={t("advisories.decided.undoLabel", {
									name: row.name,
								})}
								onClick={() => {
									undo.onUndo(row.decision.decisionId);
								}}
							>
								{t("advisories.decided.undo")}
							</Button>
						)}
					</li>
				))}
			</ul>
		</Disclosure>
	);
};
