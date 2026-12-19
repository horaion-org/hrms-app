import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { formatDate } from "@/components/forms/Calendar";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { PeopleIcon } from "@/components/ui/Icon";
import { OverflowMenu, OverflowMenuItem } from "@/components/ui/OverflowMenu";
import type {
	Site,
	SiteOfficer,
	SiteOfficerStatus,
} from "@/features/sites/api";
import { SiteOfficerDialog } from "@/features/sites/SiteOfficerDialog";
import { siteOfficerRemovalRefusal } from "@/features/sites/siteRefusal";
import {
	useRemoveSiteOfficer,
	useSetSiteOfficer,
	useSiteOfficers,
} from "@/features/sites/useSiteOfficers";

export type SiteOfficersCardProps = {
	companyId: string;
	site: Site;
	className?: string;
};

const key = "organisation.sites.officers";

const STATUS_TONES: Record<SiteOfficerStatus, BadgeTone> = {
	APPROVED: "success",
	NOT_TO_BE_DEPLOYED: "error",
	UNKNOWN: "neutral",
};

/** Which dialog is open: adding, changing an entry, or confirming a removal. */
type Open =
	| { kind: "add" }
	| { kind: "change"; officer: SiteOfficer }
	| { kind: "remove"; officer: SiteOfficer };

/**
 * A site's officers list: each person's name, whether they are approved or
 * not to be deployed there, the day it was decided and the confidential
 * note, with Add, Change and Remove. Render only for someone with
 * `branch:update` at the site's Branch: the API reads and changes the list
 * under that key alone.
 */
export const SiteOfficersCard = ({
	companyId,
	site,
	className,
}: SiteOfficersCardProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	const locale = formattingLocale(i18n);
	const officers = useSiteOfficers(companyId, site);
	const save = useSetSiteOfficer(companyId);
	const remove = useRemoveSiteOfficer(companyId);
	const [open, setOpen] = useState<Open>();
	const close = (): void => {
		remove.reset();
		setOpen(undefined);
	};
	const columns = useMemo(
		(): Array<DataTableColumn<SiteOfficer>> => [
			{
				id: "name",
				header: t(`${key}.name`),
				cell: (officer) => officer.displayName,
			},
			{
				id: "status",
				header: t(`${key}.statusHeader`),
				cell: (officer) => (
					<Badge tone={STATUS_TONES[officer.status]}>
						{t(`${key}.status.${officer.status}`)}
					</Badge>
				),
			},
			{
				id: "decidedOn",
				header: t(`${key}.decidedOn`),
				cell: (officer) =>
					officer.decidedOn
						? formatDate(officer.decidedOn, locale)
						: t(`${key}.none`),
				hideBelow: "sm",
			},
			{
				id: "note",
				header: t(`${key}.note`),
				cell: (officer) => (
					<span className="block max-w-60 truncate text-sm text-neutral-700">
						{officer.note ?? t(`${key}.none`)}
					</span>
				),
				hideBelow: "md",
			},
			{
				id: "actions",
				header: t("organisation.list.actions"),
				cell: (officer) => (
					<OverflowMenu
						label={t(`${key}.menu`, { name: officer.displayName })}
						variant="icon"
					>
						<OverflowMenuItem
							onClick={() => {
								setOpen({ kind: "change", officer });
							}}
						>
							{t(`${key}.change`)}
						</OverflowMenuItem>
						<OverflowMenuItem
							tone="danger"
							onClick={() => {
								setOpen({ kind: "remove", officer });
							}}
						>
							{t(`${key}.remove`)}
						</OverflowMenuItem>
					</OverflowMenu>
				),
				headerClassName: "w-20",
				pin: "end",
			},
		],
		[t, locale]
	);

	return (
		<Card
			className={className}
			icon={PeopleIcon}
			title={t(`${key}.title`)}
			action={
				<Button
					variant="hyperlink"
					onClick={() => {
						setOpen({ kind: "add" });
					}}
				>
					{t(`${key}.add`)}
				</Button>
			}
		>
			{officers.isError ? (
				<p className="text-sm text-error-700" role="alert">
					{t(`${key}.loadFailed`)}
				</p>
			) : (
				<DataTable
					columns={columns}
					data={officers.data ?? []}
					getRowId={(officer) => officer.membershipId}
					label={t(`${key}.label`, { code: site.code })}
					emptyState={
						officers.isPending
							? t("organisation.list.loading")
							: t(`${key}.empty`)
					}
				/>
			)}
			{(open?.kind === "add" || open?.kind === "change") && (
				<SiteOfficerDialog
					companyId={companyId}
					editing={open.kind === "change" ? open.officer : undefined}
					siteCode={site.code}
					onClose={close}
					onSubmit={async (membershipId, body) => {
						await save.mutateAsync({
							branchId: site.branchId,
							siteId: site.siteId,
							membershipId,
							body,
						});
					}}
				/>
			)}
			{open?.kind === "remove" && (
				<ConfirmDialog
					cancelLabel={t(`${key}.confirmRemove.cancel`)}
					confirmLabel={t(`${key}.confirmRemove.confirm`)}
					description={t(`${key}.confirmRemove.description`)}
					submitting={remove.isPending}
					tone="danger"
					error={
						remove.error
							? siteOfficerRemovalRefusal(remove.error, t)
							: undefined
					}
					title={t(`${key}.confirmRemove.title`, {
						name: open.officer.displayName,
						code: site.code,
					})}
					onClose={close}
					onConfirm={() => {
						remove.mutate(
							{
								branchId: site.branchId,
								siteId: site.siteId,
								membershipId: open.officer.membershipId,
							},
							{ onSuccess: close }
						);
					}}
				/>
			)}
		</Card>
	);
};
