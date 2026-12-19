import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { Select } from "@/components/forms/Select";
import { Card } from "@/components/ui/Card";
import { OrganisationIcon } from "@/components/ui/Icon";
import type { MemberProfileDetail } from "@/features/people/api";
import { isRefused } from "@/features/people/profileEditAccess";
import {
	useMemberSite,
	useSetMemberSite,
} from "@/features/sites/useMemberSite";
import { useSites } from "@/features/sites/useSites";

export type AssignedSiteCardProps = {
	companyId: string;
	profile: MemberProfileDetail;
	/** Whether the person viewing may change it (`member_profile:update` at the person's unit); false leaves it read-only. */
	changeable: boolean;
	className?: string;
};

const key = "people.site";

/**
 * The client site a person is assigned to, "None" without one. When
 * `changeable`, a choice of the active sites (and None), saved on change.
 * Nothing is drawn when the API refuses the read.
 */
export const AssignedSiteCard = ({
	companyId,
	profile,
	changeable,
	className,
}: AssignedSiteCardProps): FunctionComponent => {
	const { t } = useTranslation();
	const labelId = useId();
	const assigned = useMemberSite(companyId, profile.membershipId);
	const sites = useSites(companyId, { status: "ACTIVE" });
	const save = useSetMemberSite(companyId, profile.membershipId);
	if (isRefused(assigned.error)) return null;
	const site = assigned.data;
	const options = [
		{ value: "", label: t(`${key}.none`) },
		...(sites.status === "ready" ? sites.items : []).map((option) => ({
			value: option.siteId,
			label: `${option.code} · ${option.name}`,
		})),
	];

	return (
		<Card
			className={className}
			icon={OrganisationIcon}
			title={t(`${key}.title`)}
		>
			{assigned.isPending && (
				<p className="text-sm text-neutral-700">{t(`${key}.loading`)}</p>
			)}
			{assigned.isError && (
				<p className="text-sm text-error-700" role="alert">
					{t(`${key}.failed`)}
				</p>
			)}
			{assigned.isSuccess && !changeable && (
				<p className="text-base text-neutral-900">
					{site ? `${site.siteCode} · ${site.siteName}` : t(`${key}.none`)}
				</p>
			)}
			{assigned.isSuccess && changeable && (
				<div className="flex flex-col gap-2">
					<span className="text-sm font-medium text-neutral-900" id={labelId}>
						{t(`${key}.label`)}
					</span>
					<Select
						aria-labelledby={labelId}
						disabled={save.isPending}
						options={options}
						value={site?.siteId ?? ""}
						onChange={(siteId) => {
							save.mutate(siteId || null);
						}}
					/>
				</div>
			)}
			{save.isError && (
				<p className="mt-2 text-sm text-error-700" role="alert">
					{t(`${key}.saveFailed`)}
				</p>
			)}
		</Card>
	);
};
