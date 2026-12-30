import { Trans, useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { AdvisoryCheckPanel } from "@/features/advisories/AdvisoryCheckPanel";
import { AdvisoryComingUpList } from "@/features/advisories/AdvisoryComingUpList";
import { AdvisoryComparisonList } from "@/features/advisories/AdvisoryComparisonList";
import { AdvisoryCounts } from "@/features/advisories/AdvisoryCounts";
import {
	AdvisoryDecidedList,
	type Undo,
} from "@/features/advisories/AdvisoryDecidedList";
import type { Decide } from "@/features/advisories/AdvisoryDecisionActions";
import { AdvisoryHandledOutside } from "@/features/advisories/AdvisoryHandledOutside";
import { AdvisoryList } from "@/features/advisories/AdvisoryList";
import { advisoryDecisionRefusal } from "@/features/advisories/advisoryRefusal";
import {
	advisorySectionsOf,
	checkLineOf,
	comparedCountsOf,
	emptyStateOf,
	runNoticeOf,
	standingCountsOf,
} from "@/features/advisories/advisoryScreen";
import { dailyCheckTimeOf } from "@/features/advisories/dailyCheckTime";
import { useAdvisories } from "@/features/advisories/useAdvisories";
import { useAdvisoryActions } from "@/features/advisories/useAdvisoryActions";
import { useAdvisoryRunFollow } from "@/features/advisories/useAdvisoryRunFollow";
import { COMPANY_SCOPE } from "@/features/workspace/scopes";
import { useAccess } from "@/features/workspace/useAccess";
import { useCurrentCompanyId } from "@/features/workspace/useCurrentCompany";

/**
 * Regulation advisories, labelled as guidance and not legal advice. The
 * page answers three questions in order: how the company stands (three
 * numbers), what its rules say against the law (compared by code, one line
 * each), and what is changing and when. The model's other findings follow
 * as cards; what the product cannot act on is one folded line, and what was
 * decided another. Checks run by themselves every day; the page follows a
 * check in progress and reads itself again when it ends. Deciding is for
 * people with `advisory:run`.
 */
export const Advisories = (): FunctionComponent => {
	const { t, i18n } = useTranslation();
	const companyId = useCurrentCompanyId();
	const access = useAccess();
	const state = useAdvisories(companyId);
	const advisories = state.status === "ready" ? state.advisories : undefined;
	useAdvisoryRunFollow(companyId, advisories?.latestRun ?? null);
	const { decide, undo } = useAdvisoryActions(companyId);
	// `advisory:run` gates deciding only: checks run by themselves every day.
	const canDecide = access.can("advisory:run", COMPANY_SCOPE);
	const decisionError = decide.error ?? undo.error;
	const emptyState = advisories && emptyStateOf(advisories);
	const sections = advisories && advisorySectionsOf(advisories);
	const decided =
		(sections?.decidedComparisons.length ?? 0) +
		(sections?.decidedAdvisories.length ?? 0);
	const decideOptions: Decide | undefined = canDecide
		? {
				onDecide: (subjectKey, decision): void => {
					decide.mutate({ subjectKey, decision });
				},
				pending: decide.isPending,
			}
		: undefined;
	const undoOptions: Undo | undefined = canDecide
		? {
				onUndo: (decisionId): void => {
					undo.mutate(decisionId);
				},
				pending: undo.isPending,
			}
		: undefined;

	return (
		<>
			<h1 className="text-4xl font-medium text-neutral-900">
				{t("advisories.title")}
			</h1>
			<Callout className="mt-4" tone="neutral">
				{t("advisories.aiLabel")}
			</Callout>
			{state.status === "hidden" && (
				<p className="mt-10 text-sm text-neutral-700">
					{t("advisories.hidden")}
				</p>
			)}
			{state.status === "error" && (
				<p className="mt-10 text-sm text-error-700" role="alert">
					{t("advisories.failed")}
				</p>
			)}
			{advisories && sections && (
				<div className="mt-8 flex flex-col gap-8">
					<AdvisoryCheckPanel
						checkLine={checkLineOf(advisories)}
						comparedCounts={comparedCountsOf(advisories.run)}
						notice={runNoticeOf(advisories.latestRun)}
						dailyCheckTime={dailyCheckTimeOf(
							advisories.dailyCheckFrom,
							advisories.dailyCheckZone,
							formattingLocale(i18n),
							new Date()
						)}
					/>
					{(advisories.comparisons.length > 0 || emptyState === undefined) && (
						<AdvisoryCounts counts={standingCountsOf(sections)} />
					)}
					{decisionError && (
						<p className="text-sm text-error-700" role="alert">
							{advisoryDecisionRefusal(decisionError, t)}
						</p>
					)}
					{sections.comparisons.length > 0 && (
						<AdvisoryComparisonList
							comparisons={sections.comparisons}
							decide={decideOptions}
						/>
					)}
					{emptyState === "noIndustry" && (
						<p className="text-sm text-neutral-700">
							<Trans
								i18nKey="advisories.empty.noIndustry"
								components={[
									<Button
										key="profile"
										search={{ section: "profile" }}
										to="/settings"
										variant="textlink"
									/>,
								]}
							/>
						</p>
					)}
					{emptyState !== undefined && emptyState !== "noIndustry" && (
						<p className="text-sm text-neutral-700">
							{t(`advisories.empty.${emptyState}`)}
						</p>
					)}
					{sections.comingUp.length > 0 && (
						<AdvisoryComingUpList advisories={sections.comingUp} />
					)}
					{sections.alsoWorthALook.length > 0 && (
						<AdvisoryList
							advisories={sections.alsoWorthALook}
							decide={decideOptions}
						/>
					)}
					{(sections.handledOutside.length > 0 || decided > 0) && (
						<div className="flex flex-col gap-3">
							{sections.handledOutside.length > 0 && (
								<AdvisoryHandledOutside advisories={sections.handledOutside} />
							)}
							{decided > 0 && (
								<AdvisoryDecidedList
									advisories={sections.decidedAdvisories}
									comparisons={sections.decidedComparisons}
									undo={undoOptions}
								/>
							)}
						</div>
					)}
				</div>
			)}
		</>
	);
};
