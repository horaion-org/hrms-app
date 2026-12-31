import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { fullDaysWindow } from "@/features/leave/fullDays";
import {
	daysOverHeadcountLimitsQuery,
	type DayOverHeadcountLimit,
} from "@/features/leave/leaveHeadcountLimitDays";

const NO_DAYS: Array<DayOverHeadcountLimit> = [];

/**
 * The full days an apply form marks for a leave type: the caller's own
 * without `memberId`. None while they load or when they can't be read, so
 * nothing is held back by a failed read: the API still decides.
 */
export const useDaysOverHeadcountLimits = (
	companyId: string | undefined,
	leaveType: string,
	memberId: string | undefined,
	personKnown: boolean
): Array<DayOverHeadcountLimit> => {
	const allowed = companyId !== undefined && personKnown && leaveType !== "";
	const { data } = useQuery(
		daysOverHeadcountLimitsQuery(
			companyId ?? "",
			{ leaveType, ...fullDaysWindow(dayjs()) },
			memberId,
			allowed
		)
	);
	// Before a person is chosen the key falls back to the reader's own days: never show those.
	return allowed ? (data ?? NO_DAYS) : NO_DAYS;
};
