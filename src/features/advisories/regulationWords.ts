import type { AdvisoryRegulation } from "@/features/advisories/api";

/** Whether a regulation is guidance, which the page never calls law; an unknown weight is not. */
export const isGuidance = (regulation: AdvisoryRegulation | null): boolean =>
	regulation?.legalWeight === "OFFICIAL_GUIDELINE" ||
	regulation?.legalWeight === "INDUSTRY_AGREEMENT";
