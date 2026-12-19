import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, type LinkProps } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { timeAgo } from "@/common/relativeTime";
import type { FunctionComponent } from "@/common/types";
import { ActivityItem } from "@/components/ui/ActivityItem";
import { OverflowMenu, OverflowMenuItem } from "@/components/ui/OverflowMenu";
import { StatCard } from "@/components/ui/StatCard";
import { useGrades } from "@/features/grades/useGrades";
import { useSites } from "@/features/sites/useSites";
import { describeActivity } from "@/features/organisation/activity";
import { ActivityTitle } from "@/features/organisation/ActivityTitle";
import { failedReadProblem } from "@/features/organisation/listColumns";
import { ListProblem } from "@/features/organisation/ListProblem";
import {
	useOrganisationOverview,
	type Visible,
} from "@/features/organisation/useOrganisationOverview";
import { workspaceQuery } from "@/features/workspace/api";
import { retry } from "@/features/workspace/retry";
import { COMPANY_SCOPE } from "@/features/workspace/scopes";
import { useAccess } from "@/features/workspace/useAccess";
import { useCurrentCompanyId } from "@/features/workspace/useCurrentCompany";

export const Organisation = (): FunctionComponent => {
	const companyId = useCurrentCompanyId();
	const { t, i18n } = useTranslation();
	const overview = useOrganisationOverview(companyId);
	// The overview fails only when the workspace read does; the same read, to say why and read it again.
	const workspace = useQuery({ ...workspaceQuery, retry });
	const navigate = useNavigate();
	const access = useAccess();
	// Importing creates branches, which needs the key company-wide.
	const canImport = access.can("branch:create", COMPANY_SCOPE);
	// The ladder is read by anyone who may read people somewhere.
	const canReadGrades = access.canAnywhere("member_profile:read");
	const grades = useGrades(companyId);
	const sites = useSites(companyId, {});
	const numbers = new Intl.NumberFormat(i18n.language);
	const figure = (stat: Visible<{ count: number | undefined }>): string =>
		!stat.hidden && stat.count !== undefined
			? numbers.format(stat.count)
			: t("organisation.unknownCount");
	const now = new Date();
	const viewAll = (to: LinkProps["to"]): FunctionComponent => (
		<Link
			// 44 px tall on touch screens, a fingertip's target; as drawn with a mouse.
			className="inline-flex shrink-0 items-center text-base font-semibold text-ink-blue-900 underline decoration-2 underline-offset-2 hover:text-ink-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-blue-500 pointer-coarse:min-h-11"
			to={to}
		>
			{t("organisation.viewAll")}
		</Link>
	);

	return (
		<>
			<div className="flex items-start justify-between gap-4">
				<h1 className="text-4xl font-medium text-neutral-900">
					{t("organisation.title")}
				</h1>
				{canImport && (
					<OverflowMenu
						label={t("organisation.import.moreActions")}
						variant="icon"
					>
						<OverflowMenuItem
							onClick={() => {
								void navigate({ to: "/settings/data/import-organisation" });
							}}
						>
							{t("organisation.import.menu")}
						</OverflowMenuItem>
					</OverflowMenu>
				)}
			</div>
			<p className="mt-4 text-sm text-neutral-800">
				{t("organisation.subtitle")}
			</p>
			{overview.status === "error" && (
				<ListProblem
					problem={failedReadProblem(workspace, t("organisation.failed"), t)}
				/>
			)}
			{overview.status === "ready" && (
				<>
					<div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
						{!overview.branches.hidden && (
							<StatCard
								action={viewAll("/organisation/branches")}
								caption={t("organisation.branches.caption")}
								title={t("organisation.branches.title")}
								value={figure(overview.branches)}
							/>
						)}
						{!overview.departments.hidden && (
							<StatCard
								action={viewAll("/organisation/departments")}
								caption={t("organisation.departments.caption")}
								title={t("organisation.departments.title")}
								value={figure(overview.departments)}
							/>
						)}
						{!overview.jobTitles.hidden && (
							<StatCard
								action={viewAll("/organisation/job-titles")}
								caption={t("organisation.jobTitles.caption")}
								title={t("organisation.jobTitles.title")}
								value={figure(overview.jobTitles)}
							/>
						)}
						{!overview.skills.hidden && (
							<StatCard
								action={viewAll("/organisation/skills")}
								caption={t("organisation.skills.caption")}
								title={t("organisation.skills.title")}
								value={figure(overview.skills)}
							/>
						)}
						{canReadGrades && (
							<StatCard
								action={viewAll("/organisation/grades")}
								caption={t("organisation.grades.caption")}
								title={t("organisation.grades.title")}
								value={figure({ hidden: false, count: grades.data?.length })}
							/>
						)}
						{sites.status !== "hidden" && (
							<StatCard
								action={viewAll("/organisation/sites")}
								caption={t("organisation.sites.caption")}
								title={t("organisation.sites.title")}
								value={figure({
									hidden: false,
									count: sites.status === "ready" ? sites.total : undefined,
								})}
							/>
						)}
					</div>
					{!overview.activity.hidden && (
						<section aria-labelledby="recent-activity" className="mt-12">
							<h2
								className="text-base text-ink-blue-600 uppercase"
								id="recent-activity"
							>
								{t("organisation.activity.title")}
							</h2>
							{overview.activity.failed && (
								<p className="mt-6 text-sm text-error-700" role="alert">
									{t("organisation.activity.failed")}
								</p>
							)}
							{overview.activity.events?.length === 0 && (
								<p className="mt-6 text-sm text-neutral-700">
									{t("organisation.activity.empty")}
								</p>
							)}
							{overview.activity.events !== undefined &&
								overview.activity.events.length > 0 && (
									<ul className="mt-6 flex flex-col gap-7">
										{overview.activity.events.map((event) => {
											const activity = describeActivity(event, t);
											return (
												<li key={activity.id}>
													<ActivityItem
														icon={activity.icon}
														title={<ActivityTitle activity={activity} />}
														details={[
															event.actorDisplayName &&
																t("organisation.activity.by", {
																	name: event.actorDisplayName,
																}),
															<time key="time" dateTime={event.occurredAt}>
																{timeAgo(
																	event.occurredAt,
																	now,
																	i18n.language
																) ?? t("organisation.activity.justNow")}
															</time>,
														]}
													/>
												</li>
											);
										})}
									</ul>
								)}
						</section>
					)}
				</>
			)}
		</>
	);
};
