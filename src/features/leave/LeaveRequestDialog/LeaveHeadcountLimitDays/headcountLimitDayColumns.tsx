import type { TFunction } from "i18next";
import { Badge } from "@/components/ui/Badge";
import type { DataTableColumn } from "@/components/ui/DataTable";
import { shortDay } from "@/features/leave/dates";
import type { RequestHeadcountLimitDay } from "@/features/leave/leaveHeadcountLimitDays";

const key = "leave.headcountLimit.requestDays";

/** Each day, and how many would be on leave if the request is approved, against the most allowed. */
export const headcountLimitDayColumns = (
	t: TFunction,
	language: string
): Array<DataTableColumn<RequestHeadcountLimitDay>> => [
	{
		id: "day",
		header: t(`${key}.day`),
		cell: ({ date }) => <time dateTime={date}>{shortDay(date, language)}</time>,
	},
	{
		id: "ifApproved",
		header: t(`${key}.ifApproved`),
		cell: ({ peopleOnLeave, maxPeopleOnLeave, over }) => (
			<Badge tone={over ? "error" : "success"}>
				{t(over ? `${key}.overBadge` : `${key}.fitsBadge`, {
					people: peopleOnLeave + 1,
					max: maxPeopleOnLeave,
				})}
			</Badge>
		),
	},
];
