import type { TFunction } from "i18next";
import { Badge } from "@/components/ui/Badge";
import type { DataTableColumn } from "@/components/ui/DataTable";
import { shortDay } from "@/features/leave/dates";
import type { RequestHeadcountLimitDay } from "@/features/leave/leaveHeadcountLimitDays";

const key = "leave.headcountLimit.requestDays";

/** Each day, how many others are already off, and the count with this person against the most allowed. */
export const headcountLimitDayColumns = (
	t: TFunction,
	{ name, language }: { name: string; language: string }
): Array<DataTableColumn<RequestHeadcountLimitDay>> => [
	{
		id: "day",
		header: t(`${key}.day`),
		cell: ({ date }) => <time dateTime={date}>{shortDay(date, language)}</time>,
	},
	{
		id: "alreadyOff",
		header: t(`${key}.alreadyOff`),
		cell: ({ peopleOnLeave }) => peopleOnLeave,
	},
	{
		id: "withPerson",
		header: t(`${key}.withPerson`, { name }),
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
