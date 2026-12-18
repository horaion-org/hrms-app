import type {
	FindingsConflict,
	FindingsDiagnostic,
} from "@/features/scheduling/schedules/api";
import type { ScheduleClearanceDay } from "@/features/scheduling/clearance/api";
import type { ClearanceProblem } from "@/features/skills/api";

/*
 * One thing the engine found, as the roster page shows it: in the findings
 * panel and in a grid marker's popover alike. A diagnostic is about the
 * schedule's setup; everything else is about the roster itself. A
 * not-cleared day is the API's clearance read, shown the same way.
 */

export type Finding =
	| { kind: "conflict"; conflict: FindingsConflict }
	/** An error or a day's message, in the engine's words, with its day if it names one. */
	| { kind: "message"; date: string | null; message: string }
	| { kind: "diagnostic"; diagnostic: FindingsDiagnostic }
	/** A member's day they are not cleared to work, with why; the API's, not the engine's. */
	| {
			kind: "notCleared";
			membershipId: string;
			date: string;
			problems: ReadonlyArray<ClearanceProblem>;
	  };

/** One finding per message, each with the day the messages name, if any. */
export const messageFindings = (
	date: string | null,
	messages: ReadonlyArray<string>
): Array<Finding> =>
	messages.map((message) => ({ kind: "message", date, message }));

/** One finding per day a member is not cleared to work. */
export const notClearedFindings = (
	days: ReadonlyArray<ScheduleClearanceDay>
): Array<Finding> =>
	days.map(({ membershipId, date, problems }) => ({
		kind: "notCleared",
		membershipId,
		date,
		problems,
	}));

export type FindingTone = "error" | "warning" | "info";

/** Diagnostics that only inform, whatever severity they come with: days of a days-off block that were not filled in. */
const INFO_CODES: ReadonlyArray<string> = ["OFF_BLOCK_HISTORY_MISSING"];

/**
 * Roster notes read as errors. A diagnostic reads by its severity, which the
 * engine sends as "warning" for most codes; an unknown severity reads as a
 * warning too, and a code that only informs always reads as information.
 */
export const findingTone = (finding: Finding): FindingTone => {
	if (finding.kind !== "diagnostic") return "error";
	if (INFO_CODES.includes(finding.diagnostic.code)) return "info";
	const severity = finding.diagnostic.severity.toLowerCase();
	if (severity === "error" || severity === "critical") return "error";
	if (severity === "info") return "info";
	return "warning";
};

const TONE_STRENGTH: Record<FindingTone, number> = {
	info: 0,
	warning: 1,
	error: 2,
};

/** The tone of the most serious finding; info when there are none. */
export const strongestTone = (findings: ReadonlyArray<Finding>): FindingTone =>
	findings
		.map(findingTone)
		.reduce<FindingTone>(
			(strongest, tone) =>
				TONE_STRENGTH[tone] > TONE_STRENGTH[strongest] ? tone : strongest,
			"info"
		);

/** How many people a finding stands for: a shift left short counts each person it is short; anything else counts once. */
export const findingWeight = (finding: Finding): number =>
	finding.kind === "conflict" ? Math.max(finding.conflict.missing, 1) : 1;

/** Whether a diagnostic only explains the roster (the engine's "info"): nothing to fix. */
export const isInfoDiagnostic = (diagnostic: FindingsDiagnostic): boolean =>
	findingTone({ kind: "diagnostic", diagnostic }) === "info";
