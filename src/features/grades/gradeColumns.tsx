import type { TFunction } from "i18next";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import type { DataTableColumn } from "@/components/ui/DataTable";
import type { Grade } from "@/features/grades/api";
import { actionsColumn, nameColumn } from "@/features/organisation/listColumns";

const key = "organisation.grades";

/** A grade's status as a Badge; a status newer than the app reads as unknown. */
const gradeStatusBadge = (grade: Grade, t: TFunction): ReactNode => (
	<Badge tone={grade.status === "ACTIVE" ? "success" : "neutral"}>
		{grade.status === "UNKNOWN"
			? t(`${key}.statusUnknown`)
			: t(`organisation.status.${grade.status}`)}
	</Badge>
);

/** The least months in the grade below, or "—" when none is asked. */
const monthsLabel = (grade: Grade, t: TFunction): string =>
	grade.monthsInGradeBelow
		? t(`${key}.months`, { count: grade.monthsInGradeBelow })
		: t(`${key}.none`);

/**
 * The ladder's columns, lowest rank first: rank, code, name, months in the
 * grade below, status, and the row's actions (Edit and a menu of `menu`).
 * Phones keep the code, the name and the actions.
 */
export const gradeColumns = (
	t: TFunction,
	menu: (grade: Grade) => ReactNode,
	canEdit: (grade: Grade) => boolean,
	onEdit: (grade: Grade) => void
): Array<DataTableColumn<Grade>> => [
	{
		id: "rank",
		header: t(`${key}.rank`),
		cell: (grade) => grade.rank,
		headerClassName: "w-20",
		hideBelow: "sm",
	},
	{
		id: "code",
		header: t(`${key}.code`),
		cell: (grade) => grade.code,
		headerClassName: "w-30",
	},
	nameColumn<Grade>(t(`${key}.name`)),
	{
		id: "months",
		header: t(`${key}.monthsInGradeBelow`),
		cell: (grade) => monthsLabel(grade, t),
		hideBelow: "md",
	},
	{
		id: "status",
		header: t("organisation.list.status"),
		cell: (grade) => gradeStatusBadge(grade, t),
		headerClassName: "w-30",
		hideBelow: "sm",
	},
	actionsColumn<Grade>(t, menu, canEdit, onEdit),
];
