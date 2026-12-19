import type { TFunction } from "i18next";
import type { ReactNode } from "react";
import { joinClassNames } from "@/common/joinClassNames";
import { Badge } from "@/components/ui/Badge";
import type { DataTableColumn } from "@/components/ui/DataTable";
import type { SiteStatus, SiteSummary } from "@/features/sites/api";

const key = "organisation.sites";

/** A site's or post's status as a Badge; a status newer than the app reads as unknown. */
export const siteStatusBadge = (
	status: SiteStatus,
	t: TFunction
): ReactNode => (
	<Badge tone={status === "ACTIVE" ? "success" : "neutral"}>
		{status === "UNKNOWN"
			? t(`${key}.statusUnknown`)
			: t(`organisation.status.${status}`)}
	</Badge>
);

/**
 * The site list's columns: the site (its name and code, chosen with a
 * click), its type, its posts and its status. Phones keep the site and its
 * status.
 */
export const siteColumns = (
	t: TFunction,
	chosenSiteId: string | undefined,
	onChoose: (site: SiteSummary) => void
): Array<DataTableColumn<SiteSummary>> => [
	{
		id: "site",
		header: t(`${key}.site`),
		cell: (site) => (
			<button
				aria-pressed={site.siteId === chosenSiteId}
				type="button"
				className={joinClassNames(
					"cursor-pointer text-left text-ink-blue-900 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-blue-500",
					site.siteId === chosenSiteId && "font-semibold"
				)}
				onClick={() => {
					onChoose(site);
				}}
			>
				<span className="block">{site.name}</span>
				<span className="block text-sm text-neutral-700">{site.code}</span>
			</button>
		),
	},
	{
		id: "type",
		header: t(`${key}.type`),
		cell: (site) => site.siteType ?? t(`${key}.none`),
		hideBelow: "md",
	},
	{
		id: "posts",
		header: t(`${key}.postCount`),
		cell: (site) => site.postCount,
		headerClassName: "w-20",
		hideBelow: "sm",
	},
	{
		id: "status",
		header: t("organisation.list.status"),
		cell: (site) => siteStatusBadge(site.status, t),
		headerClassName: "w-30",
	},
];
