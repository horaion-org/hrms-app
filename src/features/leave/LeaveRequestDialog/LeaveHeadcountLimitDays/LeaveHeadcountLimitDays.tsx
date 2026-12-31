import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { Callout } from "@/components/ui/Callout";
import { DataTable } from "@/components/ui/DataTable";
import { limitSentence } from "@/features/leave/leaveHeadcountLimit";
import type { RequestHeadcountLimitDay } from "@/features/leave/leaveHeadcountLimitDays";
import { headcountLimitDayColumns } from "./headcountLimitDayColumns";

export type LeaveHeadcountLimitDaysProps = {
	/** The request's days that a limit covers; one row a day. */
	days: ReadonlyArray<RequestHeadcountLimitDay>;
	/** How many days the request holds, covered by a limit or not. */
	requestDayCount: number;
};

/**
 * What approving a request does to the leave headcount limits: on how many
 * of its days it goes over, which limits, and each day's counts. Nothing at
 * all when no day goes over. Counts only, never who else is away.
 */
export const LeaveHeadcountLimitDays = ({
	days,
	requestDayCount,
}: LeaveHeadcountLimitDaysProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	const daysOver = days.filter((day) => day.over);
	if (daysOver.length === 0) return null;
	const key = "leave.headcountLimit.requestDays";
	const limitsGoneOver = new Set(daysOver.map((day) => limitSentence(day, t)));
	return (
		<>
			<Callout tone="warning">
				{t(`${key}.over`, { over: daysOver.length, count: requestDayCount })}
				{[...limitsGoneOver].map((sentence) => (
					<span key={sentence} className="mt-1 block font-normal">
						{sentence}
					</span>
				))}
			</Callout>
			<DataTable
				// Drops the table's own least width, which is wider than the dialog.
				className="mt-4 [&>table]:min-w-0"
				columns={headcountLimitDayColumns(t, formattingLocale(i18n))}
				data={[...days]}
				getRowId={(day) => day.date}
				label={t(`${key}.label`)}
			/>
		</>
	);
};
