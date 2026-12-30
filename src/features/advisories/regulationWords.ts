import type { TFunction } from "i18next";
import type { AdvisoryRegulation } from "@/features/advisories/api";

/** Whether a regulation is guidance, which the page never calls law; an unknown weight is not. */
export const isGuidance = (regulation: AdvisoryRegulation | null): boolean =>
	regulation?.legalWeight === "OFFICIAL_GUIDELINE" ||
	regulation?.legalWeight === "INDUSTRY_AGREEMENT";

/** The tag of a regulation that does not apply yet, "Announced" or "Proposed"; none for any other. */
export const statusTagOf = (
	regulation: AdvisoryRegulation | null,
	t: TFunction
): string | undefined =>
	regulation?.status === "ANNOUNCED" || regulation?.status === "PROPOSED"
		? t(`advisories.regulationStatus.${regulation.status}`)
		: undefined;
