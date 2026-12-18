import type { TFunction } from "i18next";
import { ApiProblemError } from "@/common/problem";
import { mapRefusal, refusalCodeOf } from "@/common/refusal";
import { minutesToWait } from "@/features/advisories/advisoryScreen";

/** Every refusal of Check now, named once (hrms-backend-v2 `Start advisory run.bru`). */
const ADVISORY_RUN_REFUSALS = {
	industryNotSet: "409 COMPANY_INDUSTRY_NOT_SET",
	noRegulations: "409 NO_REGULATIONS_TO_COMPARE",
	runOpen: "409 ADVISORY_RUN_OPEN",
	coolingDown: "429 RATE_LIMITED",
	switchedOff: "503 ADVISORIES_NOT_CONFIGURED",
} as const;

/** Whether a check was already running: the page follows that one instead. */
export const isRunAlreadyOpen = (error: unknown): boolean =>
	refusalCodeOf(error) === ADVISORY_RUN_REFUSALS.runOpen;

/** How long the API asks to wait after a recent check, in words. */
const coolingDownText = (error: unknown, t: TFunction): string => {
	const minutes = minutesToWait(
		error instanceof ApiProblemError ? error.retryAfterSeconds : undefined
	);
	return minutes === undefined
		? t("advisories.refusals.coolingDownSoon")
		: t("advisories.refusals.coolingDown", { count: minutes });
};

/**
 * Why Check now did not start a check, in the app's own words; the API's
 * prose is never shown. With no regulations yet, research in progress for
 * the profile says so instead of asking to try tomorrow.
 */
export const advisoryRunRefusal = (
	error: unknown,
	t: TFunction,
	researchInProgress: boolean
): string =>
	mapRefusal(error, {
		alerts: {
			[ADVISORY_RUN_REFUSALS.industryNotSet]: t(
				"advisories.refusals.industryNotSet"
			),
			[ADVISORY_RUN_REFUSALS.noRegulations]: researchInProgress
				? t("advisories.empty.researching")
				: t("advisories.refusals.noRegulations"),
			[ADVISORY_RUN_REFUSALS.runOpen]: t("advisories.refusals.runOpen"),
			[ADVISORY_RUN_REFUSALS.coolingDown]: coolingDownText(error, t),
			[ADVISORY_RUN_REFUSALS.switchedOff]: t("advisories.refusals.switchedOff"),
		},
		forbidden: t("advisories.refusals.forbidden"),
		stillUpdating: t("advisories.refusals.stillUpdating"),
		failed: t("advisories.refusals.failed"),
	}).message ?? t("advisories.refusals.failed");

/**
 * The subject was not found (400 on a decision, 404 on an undo): what the
 * page showed has changed since it was read, so it is read again.
 */
const DECISION_SUBJECT_GONE: ReadonlyArray<number> = [400, 404];

/**
 * Why a decision, or undoing one, did not save, in the app's own words: the
 * item changed since the page was read, or the person may no longer decide.
 */
export const advisoryDecisionRefusal = (
	error: unknown,
	t: TFunction
): string =>
	error instanceof ApiProblemError &&
	DECISION_SUBJECT_GONE.includes(error.status)
		? t("advisories.decisions.refusals.changed")
		: (mapRefusal(error, {
				forbidden: t("advisories.decisions.refusals.forbidden"),
				stillUpdating: t("advisories.decisions.refusals.stillUpdating"),
				failed: t("advisories.decisions.refusals.failed"),
			}).message ?? t("advisories.decisions.refusals.failed"));
