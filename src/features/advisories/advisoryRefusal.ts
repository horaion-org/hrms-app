import type { TFunction } from "i18next";
import { ApiProblemError } from "@/common/problem";
import { mapRefusal } from "@/common/refusal";

/**
 * The subject was not found (400 on a decision, 404 on an undo): what the
 * page showed has changed since it was read, so it is read again.
 */
const DECISION_SUBJECT_GONE: ReadonlyArray<number> = [400, 404];

/**
 * Why a decision, or undoing one, did not save, in the app's own words: the
 * item changed since the page was read, or the person may no longer decide.
 * The API's prose is never shown.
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
