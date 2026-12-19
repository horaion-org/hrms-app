import { describe, expect, it } from "vitest";
import type { CoverUnavailableReason } from "@/features/scheduling/cover/api";
import type { NotAssignedPerson } from "@/features/scheduling/cover/engineRepairApi";
import { coverOptionsFixture } from "@/features/scheduling/cover/fixtures";
import {
	notAssignedWithBars,
	type WhyNotMember,
} from "@/features/scheduling/cover/notAssignedBars";

/*
 * The QA run's gap (MBT-P01 Night, 24 Dec): Lina's licence has lapsed, Wan is
 * not approved for the site, Eli is on leave, Mia is a candidate.
 */
const ROSTER: Record<string, WhyNotMember> = {
	"m-lina": { memberProfileId: "mp-lina", displayName: "Lina Officer" },
	"m-wan": { memberProfileId: "mp-wan", displayName: "Wan Worker" },
	"m-eli": { memberProfileId: "mp-eli", displayName: "Eli Editor" },
	"m-mia": { memberProfileId: "mp-mia", displayName: "Mia Manager" },
};
const memberOf = (membershipId: string): WhyNotMember | undefined =>
	ROSTER[membershipId];

/** The engine's line for one person, by reason codes. */
const engineSays = (
	membershipId: string,
	codes: Array<string>
): NotAssignedPerson => ({
	memberProfileId: ROSTER[membershipId]!.memberProfileId,
	name: ROSTER[membershipId]!.displayName!,
	couldTake: codes.length === 0,
	reasons: codes.map((code) => ({
		code,
		rule: null,
		constraintId: null,
		constraintName: null,
	})),
});

/** The backend's list with these people unable to help. */
const backendSays = (
	unavailable: Array<[membershipId: string, reason: CoverUnavailableReason]>
): ReturnType<typeof coverOptionsFixture> =>
	coverOptionsFixture({
		options: [],
		unavailable: unavailable.map(([membershipId, reason]) => ({
			membershipId,
			reason,
		})),
	});

/** Each person's reason codes, by name. */
const codesByName = (
	people: ReadonlyArray<NotAssignedPerson>
): Record<string, Array<string>> =>
	Object.fromEntries(
		people.map((person) => [
			person.name,
			person.reasons.map((reason) => reason.code),
		])
	);

describe("notAssignedWithBars", () => {
	it("says why a not-cleared officer cannot cover, and lists the barred one the engine left out", () => {
		const people = notAssignedWithBars(
			[
				engineSays("m-lina", ["not_qualified"]),
				engineSays("m-eli", ["on_leave"]),
			],
			backendSays([
				["m-lina", "NOT_CLEARED"],
				["m-wan", "NOT_APPROVED_FOR_SITE"],
				["m-eli", "ON_LEAVE"],
			]),
			memberOf
		);

		expect(codesByName(people)).toEqual({
			"Lina Officer": ["not_cleared"],
			"Eli Editor": ["on_leave"],
			"Wan Worker": ["not_approved_for_site"],
		});
		expect(people.map((person) => person.name)).toEqual([
			"Lina Officer",
			"Eli Editor",
			"Wan Worker",
		]);
		expect(people.every((person) => person.couldTake === false)).toBe(true);
	});

	it("names each bar by its own code", () => {
		const people = notAssignedWithBars(
			[],
			backendSays([
				["m-lina", "NOT_QUALIFIED_FOR_POST"],
				["m-wan", "NOT_TO_BE_DEPLOYED_AT_SITE"],
			]),
			memberOf
		);

		expect(codesByName(people)).toEqual({
			"Lina Officer": ["not_qualified_for_post"],
			"Wan Worker": ["not_to_be_deployed_at_site"],
		});
	});

	it("keeps the engine's word for anyone the backend does not bar, and adds nobody off the roster", () => {
		const engine = [
			engineSays("m-mia", []),
			engineSays("m-eli", ["works_another_shift"]),
		];

		const people = notAssignedWithBars(
			engine,
			backendSays([
				["m-eli", "ALREADY_WORKING"],
				["m-gone", "NOT_CLEARED"],
			]),
			memberOf
		);

		expect(people).toEqual(engine);
	});

	it("corrects the engine's on leave as before, and a bar wins over it", () => {
		const people = notAssignedWithBars(
			[engineSays("m-lina", ["on_leave"]), engineSays("m-eli", ["on_leave"])],
			backendSays([
				["m-lina", "NOT_CLEARED"],
				["m-eli", "OUTSIDE_AVAILABILITY"],
			]),
			memberOf
		);

		expect(codesByName(people)).toEqual({
			"Lina Officer": ["not_cleared"],
			"Eli Editor": ["outside_availability"],
		});
	});
});
