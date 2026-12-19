import type { TFunction } from "i18next";
import type { FunctionComponent } from "@/common/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { DataTableColumn } from "@/components/ui/DataTable";
import { EditIcon, ViewIcon } from "@/components/ui/Icon";
import { statusColumn } from "@/features/organisation/listColumns";
import type { MemberProfile } from "@/features/people/api";
import { ContactCell } from "@/features/people/ContactCell";
import { PersonCell } from "@/features/people/PersonCell";
import { profileEditAccess } from "@/features/people/profileEditAccess";
import type { PeopleList } from "@/features/people/usePeople";
import type { CanAt } from "@/features/workspace/scopes";

/**
 * The People table's columns. Each sortable column's id is the API's sort
 * field, so a header's sort goes to the server as it is. Every row can be
 * viewed (the API lists only readable rows); `can` decides which can be
 * edited, each row by where it is filed, since read and update may be
 * granted at different places. The Site column names each person's
 * assigned site (`siteByMembership`). Phones keep the person and the actions;
 * Status joins from `sm` and the rest from `md`.
 */
export const peopleColumns = (
	t: TFunction,
	can: CanAt,
	/** Each person's assigned site's code, by membership id; none without one. */
	siteByMembership: Readonly<Record<string, string>> = {}
): Array<DataTableColumn<MemberProfile>> => {
	const status = statusColumn<MemberProfile>(t);
	return [
		{
			id: "displayName",
			header: t("people.employee"),
			cell: (person) => (
				<PersonCell
					employeeCode={person.employeeCode}
					membershipId={person.membershipId}
					name={person.displayName}
				/>
			),
			sortValue: (person) => person.displayName,
			headerClassName: "w-1/4",
			pin: "start",
		},
		{
			id: "department",
			header: t("people.department"),
			cell: (person) => person.departmentName ?? t("people.notSet"),
			summary: (person) => person.departmentName,
			sortValue: (person) => person.departmentName ?? "",
			hideBelow: "md",
		},
		{
			id: "jobTitle",
			header: t("people.jobTitle"),
			cell: (person) => person.jobTitleName ?? t("people.notSet"),
			summary: (person) => person.jobTitleName,
			sortValue: (person) => person.jobTitleName ?? "",
			hideBelow: "md",
		},
		{
			id: "site",
			header: t("people.site.column"),
			cell: (person) =>
				siteByMembership[person.membershipId] ?? t("people.notSet"),
			summary: (person) => siteByMembership[person.membershipId],
			hideBelow: "md",
		},
		{
			id: "contact",
			header: t("people.contact"),
			cell: (person) => (
				<ContactCell email={person.email} phone={person.phone} />
			),
			headerClassName: "w-1/4",
			hideBelow: "md",
			// One tap away for every reader: the name opens the profile, which calls and emails.
			omitFromSummary: true,
		},
		{
			...status,
			// The status, and whether the person has yet to sign in, as their profile's header shows both.
			cell: (person) => (
				<div className="flex flex-wrap items-center gap-2">
					{status.cell(person)}
					{person.invitationPending === true && (
						<Badge tone="warning">{t("people.profile.invited")}</Badge>
					)}
				</div>
			),
			hideBelow: "sm",
		},
		{
			id: "actions",
			header: t("organisation.list.actions"),
			cell: (person): FunctionComponent => {
				const profile = { membershipId: person.membershipId };
				return (
					<div className="flex items-center gap-2">
						<Button
							aria-label={t("people.view", { name: person.displayName })}
							params={profile}
							to="/people/$membershipId"
							variant="icon"
						>
							<ViewIcon />
						</Button>
						{profileEditAccess(person, can) && (
							<Button
								params={profile}
								search={{ edit: true }}
								to="/people/$membershipId"
								variant="icon"
								aria-label={t("organisation.list.edit", {
									name: person.displayName,
								})}
							>
								<EditIcon />
							</Button>
						)}
					</div>
				);
			},
			headerClassName: "w-30",
			pin: "end",
		},
	];
};

/** What the People page shows for the list's state. */
export type PeopleView = {
	rows: Array<MemberProfile>;
	/** How many people match in all, across every page. */
	total: number;
	/** Shown in the table body when `rows` is empty. */
	empty: string;
	/** Replaces the table when the list can't be shown. */
	problem?: { message: string; alert: boolean };
};

const NO_ROWS: Array<never> = [];

/**
 * The rows and copy for every state of the list. `filtered` says whether a
 * search or status filter is narrowing it, which decides the empty copy.
 */
export const describePeople = (
	list: PeopleList,
	filtered: boolean,
	t: TFunction
): PeopleView => {
	switch (list.status) {
		case "pending":
			return { rows: NO_ROWS, total: 0, empty: t("organisation.list.loading") };
		case "hidden":
			return {
				rows: NO_ROWS,
				total: 0,
				empty: t("people.empty"),
				problem: { message: t("organisation.list.forbidden"), alert: false },
			};
		case "error":
			return {
				rows: NO_ROWS,
				total: 0,
				empty: t("people.empty"),
				problem: { message: t("organisation.list.failed"), alert: true },
			};
		case "ready":
			return {
				rows: list.items,
				total: list.total,
				empty: filtered ? t("organisation.list.noMatches") : t("people.empty"),
			};
		default: {
			const exhaustive: never = list;
			return exhaustive;
		}
	}
};
