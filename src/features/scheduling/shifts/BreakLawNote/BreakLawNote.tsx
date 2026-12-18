import { useTranslation } from "react-i18next";
import { MINUTES_PER_HOUR } from "@/common/timeOfDay";
import type { FunctionComponent } from "@/common/types";
import { Callout } from "@/components/ui/Callout";
import type { BreakLaw } from "@/features/advisories/breakLaw";
import type { ScheduleShift } from "@/features/scheduling/schedules/api";
import {
	hoursFromMinutes,
	shiftMinutes,
} from "@/features/scheduling/shifts/shiftHours";

export type BreakLawNoteProps = {
	breakLaw: BreakLaw;
	/** The shift as the form holds it now; its times are both set. */
	shift: Pick<ScheduleShift, "startTime" | "endTime" | "unpaidBreakMinutes">;
};

/**
 * The note under a shift's break when the shift runs past the law's hours
 * with no unpaid break: its length, the law ("Law: a break by 6 hours.") and
 * the law's page, opened in a new tab that cannot reach back into the app.
 * A note, never a block: saving still works. Nothing otherwise, an overnight
 * shift counted past midnight.
 */
export const BreakLawNote = ({
	breakLaw,
	shift,
}: BreakLawNoteProps): FunctionComponent => {
	const { t } = useTranslation();
	const key = "scheduling.shifts.dialog.breakLaw";
	const lengthMinutes = shiftMinutes(shift);
	if (
		shift.unpaidBreakMinutes !== 0 ||
		lengthMinutes <= breakLaw.hours * MINUTES_PER_HOUR
	)
		return null;
	return (
		<Callout tone="warning">
			{t(`${key}.length`, { count: hoursFromMinutes(lengthMinutes) })}{" "}
			{t(`${key}.law`, { count: breakLaw.hours })}
			{breakLaw.sourceUrl !== null && (
				<>
					{" "}
					<a
						aria-label={t(`${key}.sourceLabel`)}
						className="text-ink-blue-700 underline underline-offset-4 hover:text-ink-blue-500"
						href={breakLaw.sourceUrl}
						rel="noopener noreferrer"
						target="_blank"
					>
						{t(`${key}.source`)}
					</a>
				</>
			)}
		</Callout>
	);
};
