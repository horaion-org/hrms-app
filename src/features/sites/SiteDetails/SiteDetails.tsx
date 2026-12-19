import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { formatDate } from "@/components/forms/Calendar";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DescriptionList } from "@/components/ui/DescriptionList";
import { OrganisationIcon } from "@/components/ui/Icon";
import type { Site } from "@/features/sites/api";
import { rosteredHours } from "@/features/sites/coverageWords";
import { Can } from "@/features/workspace/Can";
import { branchScope } from "@/features/workspace/scopes";

export type SiteDetailsProps = {
	site: Site;
	/** Paid minutes rostered at the site this month; the row waits for it. */
	rosteredMinutes?: number;
	onEdit: () => void;
	className?: string;
};

const key = "organisation.sites.details";

/**
 * A site's contract details: client, address, contract period and hours,
 * hours rostered this month against them, client contact, supervisor and
 * requirements, "—" where none is set, and an Officers row when only
 * approved officers may work there. Edit shows with `branch:update` at the
 * site's Branch.
 */
export const SiteDetails = ({
	site,
	rosteredMinutes,
	onEdit,
	className,
}: SiteDetailsProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	const locale = formattingLocale(i18n);
	const none = t(`${key}.none`);
	const date = (value: string | null): string =>
		value ? formatDate(value, locale) : none;
	return (
		<Card
			className={className}
			icon={OrganisationIcon}
			title={t(`${key}.title`, { code: site.code, name: site.name })}
			action={
				<Can at={branchScope(site.branchId)} permission="branch:update">
					<Button variant="hyperlink" onClick={onEdit}>
						{t(`${key}.edit`)}
					</Button>
				</Can>
			}
		>
			<DescriptionList
				items={[
					{ label: t(`${key}.client`), value: site.clientName },
					{ label: t(`${key}.address`), value: site.address },
					{
						label: t(`${key}.contract`),
						value: t(`${key}.contractPeriod`, {
							start: date(site.contractStart),
							end: date(site.contractEnd),
						}),
					},
					{
						label: t(`${key}.hours`),
						value:
							site.contractedHoursPerMonth === null
								? none
								: t(`${key}.hoursValue`, {
										hours: site.contractedHoursPerMonth,
									}),
					},
					...(rosteredMinutes === undefined
						? []
						: [
								{
									label: t(`${key}.rostered`),
									value:
										site.contractedHoursPerMonth === null
											? t(`${key}.rosteredHours`, {
													rostered: rosteredHours(rosteredMinutes),
												})
											: t(`${key}.rosteredOf`, {
													rostered: rosteredHours(rosteredMinutes),
													contracted: site.contractedHoursPerMonth,
												}),
								},
							]),
					{
						label: t(`${key}.clientContact`),
						value: site.clientContactName ?? none,
					},
					{
						label: t(`${key}.supervisor`),
						value: site.siteSupervisorMembershipId
							? t(`${key}.supervisorSet`)
							: none,
					},
					{
						label: t(`${key}.requirements`),
						value: site.requirements ?? none,
					},
					...(site.approvedOfficersOnly
						? [
								{
									label: t(`${key}.officers`),
									value: t(`${key}.approvedOfficersOnly`),
								},
							]
						: []),
				]}
			/>
		</Card>
	);
};
