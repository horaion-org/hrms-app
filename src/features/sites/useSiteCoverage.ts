import {
	skipToken,
	useQuery,
	type UseQueryResult,
} from "@tanstack/react-query";
import dayjs from "dayjs";
import { ISO_DATE_FORMAT } from "@/common/isoDate";
import type { DayRange } from "@/features/dashboard/api";
import { isoDay, monthDays } from "@/features/dashboard/dashboardDates";
import {
	fetchSiteCoverage,
	type SiteCoverage,
	type SiteCoverageQuery,
} from "@/features/sites/api";
import { sitesKey, type SiteRef } from "@/features/sites/useSites";
import { administrativeMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";
import { useAccess } from "@/features/workspace/useAccess";

/** How many days, today included, the posts table judges staffing over. */
export const COVERAGE_WEEK_DAYS = 7;

/** Today and the six days after it, in the browser's time zone. */
export const comingWeek = (today: Date): DayRange => ({
	from: isoDay(today),
	to: dayjs(today)
		.add(COVERAGE_WEEK_DAYS - 1, "day")
		.format(ISO_DATE_FORMAT),
});

const useCoverage = (
	companyId: string,
	query: SiteCoverageQuery,
	enabled: boolean
): UseQueryResult<SiteCoverage> =>
	useQuery({
		queryKey: [...sitesKey(companyId), "coverage", query],
		queryFn: enabled
			? ({ signal }): Promise<SiteCoverage> =>
					fetchSiteCoverage(companyId, query, signal)
			: skipToken,
		meta: administrativeMeta(companyId),
		retry,
	});

/** The next 7 days' staffing of every site the person may read (`branch:read`), within one Branch when given. */
export const useWeekCoverage = (
	companyId: string,
	branchId?: string
): UseQueryResult<SiteCoverage> => {
	const access = useAccess();
	const now = new Date();
	return useCoverage(
		companyId,
		{ ...comingWeek(now), branchId },
		access.canAnywhere("branch:read")
	);
};

/** This calendar month's staffing of one site; `site` undefined asks for nothing. */
export const useMonthCoverage = (
	companyId: string,
	site: SiteRef | undefined
): UseQueryResult<SiteCoverage> => {
	const now = new Date();
	return useCoverage(
		companyId,
		{ ...monthDays(now), branchId: site?.branchId, siteId: site?.siteId },
		site !== undefined
	);
};
