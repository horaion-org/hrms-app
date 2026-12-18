import { describe, expect, it } from "vitest";
import { scheduleClearanceDayFixture } from "@/features/scheduling/clearance/fixtures";
import {
	findingTone,
	findingWeight,
	messageFindings,
	notClearedFindings,
	strongestTone,
	type Finding,
} from "@/features/scheduling/roster/findings/finding";
import { findingsOfEveryKindFixture } from "@/features/scheduling/schedules/fixtures";

const findings = findingsOfEveryKindFixture();
const diagnostic = (severity: string): Finding => ({
	kind: "diagnostic",
	diagnostic: { ...findings.diagnostics[0]!, severity },
});
const conflict: Finding = {
	kind: "conflict",
	conflict: findings.conflicts[0]!,
};
const message: Finding = { kind: "message", date: null, message: "Short." };

describe("findingTone", () => {
	it.each([
		["warning", "warning"],
		["error", "error"],
		["CRITICAL", "error"],
		["info", "info"],
		["something-new", "warning"],
	])(
		"given_aDiagnosticOfSeverity_%s_when_toned_then_reads_%s",
		(severity, tone) => {
			expect(findingTone(diagnostic(severity))).toBe(tone);
		}
	);

	it("given_daysOfADaysOffBlockNotSent_when_toned_then_informationWhateverItsSeverity", () => {
		const notSent: Finding = {
			kind: "diagnostic",
			diagnostic: {
				...findings.diagnostics[0]!,
				code: "OFF_BLOCK_HISTORY_MISSING",
				severity: "warning",
			},
		};

		expect(findingTone(notSent)).toBe("info");
	});

	it("given_aRosterNote_when_toned_then_readsAsAnError", () => {
		expect(findingTone(conflict)).toBe("error");
		expect(findingTone(message)).toBe("error");
	});

	it("given_aNotClearedDay_when_tonedAndWeighed_then_anErrorStandingForOnePerson", () => {
		const notCleared: Finding = {
			kind: "notCleared",
			membershipId: "m-1",
			date: "2026-10-13",
			problems: [
				{
					kind: "REQUIRED_SKILL_EXPIRED",
					skillId: "skill-licence",
					skillName: "Security Officer Licence",
					jobTitleGradeCode: null,
					heldGradeCode: null,
				},
			],
		};
		expect(findingTone(notCleared)).toBe("error");
		expect(findingWeight(notCleared)).toBe(1);
	});
});

describe("strongestTone", () => {
	it("given_mixedFindings_when_compared_then_isTheMostSerious", () => {
		expect(strongestTone([diagnostic("info"), diagnostic("warning")])).toBe(
			"warning"
		);
		expect(strongestTone([diagnostic("warning"), message])).toBe("error");
	});

	it("given_noFindings_when_compared_then_isInfo", () => {
		expect(strongestTone([])).toBe("info");
	});
});

describe("notClearedFindings", () => {
	it("given_notClearedDays_when_mapped_then_oneFindingEachWithItsMemberDayAndReasons", () => {
		const day = scheduleClearanceDayFixture();

		expect(notClearedFindings([day])).toEqual([
			{
				kind: "notCleared",
				membershipId: "m-1",
				date: "2026-10-13",
				problems: day.problems,
			},
		]);
	});
});

describe("messageFindings", () => {
	it("given_messages_when_split_then_oneFindingEachWithTheDay", () => {
		expect(messageFindings("2026-10-17", ["One.", "Two."])).toEqual([
			{ kind: "message", date: "2026-10-17", message: "One." },
			{ kind: "message", date: "2026-10-17", message: "Two." },
		]);
	});
});
