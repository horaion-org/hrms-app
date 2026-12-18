import {
	useMutation,
	useQueryClient,
	type UseMutationResult,
} from "@tanstack/react-query";
import {
	advisoriesKey,
	clearAdvisoryDecision,
	setAdvisoryDecision,
	type AdvisoryDecision,
	type AdvisoryDecisionKind,
} from "@/features/advisories/api";

/** A decision on one comparison or advisory, named by its `subjectKey`. */
export type DecisionRequest = {
	subjectKey: string;
	decision: AdvisoryDecisionKind;
};

export type AdvisoryActions = {
	decide: UseMutationResult<AdvisoryDecision, Error, DecisionRequest>;
	/** Takes the decision's id. */
	undo: UseMutationResult<void, Error, string>;
};

/**
 * Deciding on something to fix, and undoing it. Either reads the
 * advisories again whether it saved or was refused, since a refusal means
 * the page is out of date. Checks run by themselves every day; nobody
 * starts one from the app.
 */
export const useAdvisoryActions = (companyId: string): AdvisoryActions => {
	const client = useQueryClient();
	const reload = (): Promise<void> =>
		client.invalidateQueries({
			queryKey: advisoriesKey(companyId),
			exact: true,
		});
	return {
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
