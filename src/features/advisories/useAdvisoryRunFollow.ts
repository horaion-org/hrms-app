import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import {
	advisoriesKey,
	advisoryRunQuery,
	isOpenRun,
	type AdvisoryRun,
} from "@/features/advisories/api";

/**
 * Follows the company's latest run while it is open, whoever started it
 * (Check now or the daily check): its status is read again every ten
 * seconds, and once it ends the advisories are read again, which shows its
 * advisories or why it failed.
 */
export const useAdvisoryRunFollow = (
	companyId: string,
	latestRun: AdvisoryRun | null
): void => {
	const client = useQueryClient();
	const open = isOpenRun(latestRun);
	const followed = useQuery(
		advisoryRunQuery(companyId, latestRun?.runId ?? "", open)
	);
	const ended =
		open && followed.data !== undefined && !isOpenRun(followed.data);
	useEffect(() => {
		// Exact: the run's own query sits under the same key and needs no new read.
		if (ended)
			void client.invalidateQueries({
				queryKey: advisoriesKey(companyId),
				exact: true,
			});
	}, [ended, client, companyId]);
};
