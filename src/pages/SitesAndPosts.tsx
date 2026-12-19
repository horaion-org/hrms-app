import { useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { matchesSearch } from "@/common/matchesSearch";
import type { FunctionComponent } from "@/common/types";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import { PlusIcon } from "@/components/ui/Icon";
import { PageToolbar } from "@/components/ui/PageToolbar";
import { StatCard } from "@/components/ui/StatCard";
import { describeList } from "@/features/organisation/listColumns";
import { ListProblem } from "@/features/organisation/ListProblem";
import { ListToolbar } from "@/features/organisation/ListToolbar";
import { companyShiftsQuery } from "@/features/scheduling/shifts/api";
import type { Post, Site, SiteSummary } from "@/features/sites/api";
import { officersPerDay, shiftsByPostOf } from "@/features/sites/coverage";
import {
	coverageByPostOf,
	openShiftsTotal,
} from "@/features/sites/coverageWords";
import { postColumns } from "@/features/sites/postColumns";
import { PostDialog } from "@/features/sites/PostDialog";
import { siteColumns } from "@/features/sites/siteColumns";
import { SiteDetails } from "@/features/sites/SiteDetails";
import { SiteDialog } from "@/features/sites/SiteDialog";
import { SiteOfficersCard } from "@/features/sites/SiteOfficersCard";
import { usePosts, useSitesPosts } from "@/features/sites/usePosts";
import {
	useMonthCoverage,
	useWeekCoverage,
} from "@/features/sites/useSiteCoverage";
import { useSite, useSites } from "@/features/sites/useSites";
import { Can } from "@/features/workspace/Can";
import { branchScope } from "@/features/workspace/scopes";
import { useAccess } from "@/features/workspace/useAccess";
import { useCurrentCompanyId } from "@/features/workspace/useCurrentCompany";

const route = getRouteApi("/_authenticated/_app/organisation/sites");
const key = "organisation.sites";

/** Which dialog is open. */
type Open =
	| { kind: "createSite" }
	| { kind: "editSite"; site: Site }
	| { kind: "createPost"; site: Site }
	| { kind: "editPost"; site: Site; post: Post };

/**
 * The company's client sites and the posts each needs staffed: tiles for
 * active sites, posts, officers a day and open shifts over the next 7 days,
 * the site list, and the chosen site's details, posts and officers. The chosen site is kept in the URL. Read with
 * `branch:read`; changed with `branch:update` at the site's Branch.
 */
export const SitesAndPosts = (): FunctionComponent => {
	const companyId = useCurrentCompanyId();
	const { t, i18n } = useTranslation();
	const access = useAccess();
	const navigate = route.useNavigate();
	const { site: requestedSiteId } = route.useSearch();
	const [search, setSearch] = useState("");
	const [open, setOpen] = useState<Open>();
	const close = (): void => {
		setOpen(undefined);
	};
	const list = useSites(companyId, {});
	const view = describeList(
		list,
		search,
		false,
		t(`${key}.empty`),
		t,
		(site: SiteSummary, query) =>
			matchesSearch(site.name, query) || matchesSearch(site.code, query)
	);
	const all = list.status === "ready" ? list.items : [];
	const active = all.filter((site) => site.status === "ACTIVE");
	const chosen =
		all.find((site) => site.siteId === requestedSiteId) ?? view.rows[0];
	const site = useSite(companyId, chosen);
	const posts = usePosts(companyId, chosen);
	const allPosts = useSitesPosts(companyId, active);
	const shifts = useQuery(
		companyShiftsQuery(companyId, undefined, access.canAnywhere("shift:read"))
	);
	const shiftsByPost = useMemo(
		() => shiftsByPostOf(shifts.data ?? []),
		[shifts.data]
	);
	const weekCoverage = useWeekCoverage(companyId);
	const coverageByPost = useMemo(
		() => coverageByPostOf(weekCoverage.data),
		[weekCoverage.data]
	);
	const monthCoverage = useMonthCoverage(companyId, chosen);
	const rosteredMinutes = monthCoverage.data?.sites.find(
		(entry) => entry.siteId === chosen?.siteId
	)?.rosteredMinutes;
	const numbers = new Intl.NumberFormat(i18n.language);
	const canEditPosts =
		chosen !== undefined &&
		access.can("branch:update", branchScope(chosen.branchId));
	const columns = useMemo(
		() =>
			siteColumns(t, chosen?.siteId, (picked) => {
				void navigate({ search: { site: picked.siteId } });
			}),
		[t, chosen?.siteId, navigate]
	);

	return (
		<>
			<h1 className="text-4xl font-medium text-neutral-900">
				{t(`${key}.title`)}
			</h1>
			<p className="mt-4 text-sm text-neutral-800">{t(`${key}.subtitle`)}</p>
			<div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
				<StatCard
					title={t(`${key}.tiles.activeSites`)}
					value={numbers.format(active.length)}
				/>
				<StatCard
					title={t(`${key}.tiles.posts`)}
					value={numbers.format(
						active.reduce((sum, summary) => sum + summary.postCount, 0)
					)}
				/>
				<StatCard
					title={t(`${key}.tiles.officersPerDay`)}
					value={numbers.format(officersPerDay(allPosts, shiftsByPost))}
				/>
				<StatCard
					title={t(`${key}.tiles.openShifts`)}
					value={numbers.format(openShiftsTotal(weekCoverage.data))}
				/>
			</div>
			<ListToolbar
				className="mt-10"
				createLabel={t(`${key}.create`)}
				search={search}
				searchLabel={t(`${key}.search`)}
				onSearchChange={setSearch}
				onCreate={
					access.canAnywhere("branch:update")
						? (): void => {
								setOpen({ kind: "createSite" });
							}
						: undefined
				}
			/>
			{view.problem ? (
				<ListProblem problem={view.problem} />
			) : (
				<>
					<div className="mt-8 grid items-start gap-8 2xl:grid-cols-2">
						<DataTable
							columns={columns}
							data={view.rows}
							emptyState={view.empty}
							getRowId={(row) => row.siteId}
							label={t(`${key}.label`)}
						/>
						{site.data && (
							<SiteDetails
								rosteredMinutes={rosteredMinutes}
								site={site.data}
								onEdit={() => {
									if (site.data) setOpen({ kind: "editSite", site: site.data });
								}}
							/>
						)}
					</div>
					{/* Full width under the site, so the posts table's ten columns stay readable. */}
					{site.data && (
						<div className="mt-8 flex min-w-0 flex-col gap-6">
							<PageToolbar
								label={t(`${key}.posts.toolbar`)}
								actions={
									<Can
										at={branchScope(site.data.branchId)}
										permission="branch:update"
									>
										<Button
											leadingIcon={<PlusIcon />}
											onClick={() => {
												if (site.data)
													setOpen({ kind: "createPost", site: site.data });
											}}
										>
											{t(`${key}.posts.add`)}
										</Button>
									</Can>
								}
							/>
							<DataTable
								data={posts.data ?? []}
								getRowId={(post) => post.postId}
								label={t(`${key}.posts.label`, { code: site.data.code })}
								columns={postColumns(
									t,
									shiftsByPost,
									coverageByPost,
									canEditPosts,
									(post) => {
										if (site.data)
											setOpen({ kind: "editPost", site: site.data, post });
									}
								)}
								emptyState={
									posts.isPending
										? t("organisation.list.loading")
										: t(`${key}.posts.empty`)
								}
							/>
							<Can
								at={branchScope(site.data.branchId)}
								permission="branch:update"
							>
								<SiteOfficersCard companyId={companyId} site={site.data} />
							</Can>
						</div>
					)}
				</>
			)}
			{open?.kind === "createSite" && (
				<SiteDialog companyId={companyId} onClose={close} />
			)}
			{open?.kind === "editSite" && (
				<SiteDialog companyId={companyId} editing={open.site} onClose={close} />
			)}
			{open?.kind === "createPost" && (
				<PostDialog companyId={companyId} site={open.site} onClose={close} />
			)}
			{open?.kind === "editPost" && (
				<PostDialog
					companyId={companyId}
					editing={open.post}
					postShifts={shiftsByPost[open.post.postId] ?? []}
					site={open.site}
					onClose={close}
				/>
			)}
		</>
	);
};
