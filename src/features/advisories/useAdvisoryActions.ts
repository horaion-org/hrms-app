import {
	useMutation,
	useQueryClient,
	type UseMutationResult,
} from "@tanstack/react-query";
import {
	advisoriesKey,
	startAdvisoryRun,
	type AdvisoryRun,
} from "@/features/advisories/api";
import { isRunAlreadyOpen } from "@/features/advisories/advisoryRefusal";

export type AdvisoryActions = {
	startRun: UseMutationResult<AdvisoryRun, Error, void>;
};

/**
 * Check now. A started check, or one already running, is then followed
 * through the advisories' latest run, so they are read again either way.
 */
export const useAdvisoryActions = (companyId: string): AdvisoryActions => {
	const client = useQueryClient();
	const reload = (): Promise<void> =>
		client.invalidateQueries({
			queryKey: advisoriesKey(companyId),
			exact: true,
		});
	return {
		startRun: useMutation({
			meta: { successMessage: "advisories.run.started" },
			mutationFn: () => startAdvisoryRun(companyId),
			onSuccess: reload,
			onError: (error) => {
				if (isRunAlreadyOpen(error)) void reload();
			},
		}),
	};
};
