import i18n from "i18next";
import { describe, expect, it } from "vitest";
import "@/common/i18n";
import {
	leaveHeadcountLimitActionSchema,
	limitAppliesToSchema,
	limitSentence,
	type LimitAppliesTo,
} from "@/features/leave/leaveHeadcountLimit";

const COMPANY: LimitAppliesTo = { kind: "WHOLE_COMPANY", names: [] };
const FRONT_DESK: LimitAppliesTo = {
	kind: "DEPARTMENTS",
	names: ["Front Desk"],
};
const BELL: LimitAppliesTo = { kind: "JOB_TITLES", names: ["Bell Attendant"] };
const BELL_AND_CONCIERGE: LimitAppliesTo = {
	kind: "JOB_TITLES",
	names: ["Bell Attendant", "Concierge"],
};

describe("limitSentence", () => {
	it.each([
		[COMPANY, 0, "No leave."],
		[COMPANY, 1, "At most 1 person on leave on the same day."],
		[COMPANY, 6, "At most 6 people on leave on the same day."],
		[FRONT_DESK, 2, "At most 2 people on leave on the same day."],
		[BELL, 0, "Bell Attendant: no leave."],
		[BELL, 1, "Bell Attendant: at most 1 on leave on the same day."],
		[
			BELL_AND_CONCIERGE,
			2,
			"Bell Attendant, Concierge: at most 2 on leave on the same day.",
		],
		// No job title chosen yet: the dialog's preview reads as a count of people.
		[
			{ kind: "JOB_TITLES", names: [] },
			2,
			"At most 2 people on leave on the same day.",
		],
	] as Array<[LimitAppliesTo, number, string]>)(
		"words %o at %i as %s",
		(appliesTo, maxPeopleOnLeave, sentence) => {
			expect(
				limitSentence({ maxPeopleOnLeave, appliesTo }, i18n.getFixedT("en"))
			).toBe(sentence);
		}
	);

	it("keeps a job title as the company wrote it in Spanish too", () => {
		expect(
			limitSentence(
				{ maxPeopleOnLeave: 2, appliesTo: BELL },
				i18n.getFixedT("es")
			)
		).toBe("Bell Attendant: como máximo 2 de permiso el mismo día.");
	});
});

describe("a limit's shapes", () => {
	it("read an action or a reach newer than the app as unknown", () => {
		expect(leaveHeadcountLimitActionSchema.parse("ASK_TWICE")).toBe("UNKNOWN");
		expect(
			limitAppliesToSchema.parse({ kind: "SKILLS", names: ["Barista"] })
		).toEqual({ kind: "UNKNOWN", names: ["Barista"] });
	});
});
