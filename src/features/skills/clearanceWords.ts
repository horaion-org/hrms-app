import type { ClearanceProblemKind } from "@/features/skills/api";

/*
 * Why a person is not cleared, in the app's words, pure: the API sends a
 * kind and the app writes every label (ADR-0003). A kind newer than the app
 * reads as plain "Not cleared".
 */

/** The translation key of a not-cleared reason's short label. */
export const clearanceProblemLabelKey = (
	kind: ClearanceProblemKind
): `organisation.skills.clearance.problem.${ClearanceProblemKind}` =>
	`organisation.skills.clearance.problem.${kind}`;
