import { Trans, useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { AdvisoryCheckPanel } from "@/features/advisories/AdvisoryCheckPanel";
import { AdvisoryList } from "@/features/advisories/AdvisoryList";
import {
	advisoryRunRefusal,
	isRunAlreadyOpen,
} from "@/features/advisories/advisoryRefusal";
import {
	checkLineOf,
	emptyStateOf,
	runNoticeOf,
} from "@/features/advisories/advisoryScreen";
import { useAdvisories } from "@/features/advisories/useAdvisories";
import { useAdvisoryActions } from "@/features/advisories/useAdvisoryActions";
import { useAdvisoryRunFollow } from "@/features/advisories/useAdvisoryRunFollow";
import { COMPANY_SCOPE } from "@/features/workspace/scopes";
import { useAccess } from "@/features/workspace/useAccess";
import { useCurrentCompanyId } from "@/features/workspace/useCurrentCompany";

/**
 * Regulation advisories: what an AI check of the company's rules against the
 * regulations for its profile found, labelled as guidance and not legal
 * advice. Shows the latest daily check, a check in progress or the latest
 * one's failure, the overall note and the advisories by type; Check now for
 * people who may run a check.
 */
export const Advisories = (): FunctionComponent => {
	const { t } = useTranslation();
	const companyId = useCurrentCompanyId();
	const access = useAccess();
	const state = useAdvisories(companyId);
	const advisories = state.status === "ready" ? state.advisories : undefined;
	useAdvisoryRunFollow(companyId, advisories?.latestRun ?? null);
	const { startRun } = useAdvisoryActions(companyId);
	// A check already running is followed, not reported as a refusal.
	const refusal =
		startRun.error && !isRunAlreadyOpen(startRun.error)
			? advisoryRunRefusal(
					startRun.error,
					t,
					advisories?.researchInProgress ?? false
				)
			: undefined;
	const emptyState = advisories && emptyStateOf(advisories);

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
			{advisories && (
				<div className="mt-8 flex flex-col gap-8">
					<AdvisoryCheckPanel
						checkLine={checkLineOf(advisories)}
						notice={runNoticeOf(advisories.latestRun)}
						checkNow={
							access.can("advisory:run", COMPANY_SCOPE)
								? {
										onRun: (): void => {
											startRun.mutate();
										},
										starting: startRun.isPending,
										refusal,
									}
								: undefined
						}
					/>
					{advisories.overallNote !== null && (
						<p className="text-sm break-words whitespace-pre-line text-neutral-900">
							{advisories.overallNote}
						</p>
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
					{emptyState === undefined && (
						<AdvisoryList advisories={advisories.advisories} />
					)}
				</div>
			)}
		</>
	);
};
