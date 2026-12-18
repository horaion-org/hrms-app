import {
	useMutation,
	useQueryClient,
	type UseMutationResult,
} from "@tanstack/react-query";
import {
	advisoriesKey,
	clearAdvisoryDecision,
	setAdvisoryDecision,
	startAdvisoryRun,
	type AdvisoryDecision,
	type AdvisoryDecisionKind,
	type AdvisoryRun,
} from "@/features/advisories/api";
import { isRunAlreadyOpen } from "@/features/advisories/advisoryRefusal";

/** A decision on one comparison or advisory, named by its `subjectKey`. */
export type DecisionRequest = {
	subjectKey: string;
	decision: AdvisoryDecisionKind;
};

export type AdvisoryActions = {
	startRun: UseMutationResult<AdvisoryRun, Error, void>;
	decide: UseMutationResult<AdvisoryDecision, Error, DecisionRequest>;
	/** Takes the decision's id. */
	undo: UseMutationResult<void, Error, string>;
};

/**
 * Check now. A started check, or one already running, is then followed
 * through the advisories' latest run, so they are read again either way.
 * A decision, or undoing one, reads the advisories again whether it saved
 * or was refused, since a refusal means the page is out of date.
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
		decide: useMutation({
			meta: { successMessage: "advisories.decisions.saved" },
			mutationFn: ({ subjectKey, decision }: DecisionRequest) =>
				setAdvisoryDecision(companyId, subjectKey, decision),
			onSettled: reload,
		}),
		undo: useMutation({
			meta: { successMessage: "advisories.decisions.undone" },
			mutationFn: (decisionId: string) =>
				clearAdvisoryDecision(companyId, decisionId),
			onSettled: reload,
		}),
	};
};
