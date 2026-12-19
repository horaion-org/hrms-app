import type {
	CoverOptions,
	CoverUnavailableReason,
} from "@/features/scheduling/cover/api";
import type { NotAssignedPerson } from "@/features/scheduling/cover/engineRepairApi";
import { notAssignedWithLeaveCorrected } from "@/features/scheduling/cover/notAssignedLeave";

/*
 * The engine's why-not list, with the backend's clearance and site bars put
 * in, pure: the engine is sent a not-cleared day and a site bar alike, as
 * shifts the person is not qualified for, so it cannot say which, and it
 * leaves out someone barred from the whole site. The backend's list names
 * the bar, so its reason replaces the engine's for that person.
 */

/** The backend's bars, each as the app's own why-not reason code (`notAssignedWords`). */
const BAR_CODES: Partial<Record<CoverUnavailableReason, string>> = {
	NOT_CLEARED: "not_cleared",
	NOT_QUALIFIED_FOR_POST: "not_qualified_for_post",
	NOT_APPROVED_FOR_SITE: "not_approved_for_site",
	NOT_TO_BE_DEPLOYED_AT_SITE: "not_to_be_deployed_at_site",
};

/** Someone on the roster, as the why-not list names them. */
export type WhyNotMember = {
	memberProfileId: string;
	displayName: string | null;
};

/** A barred person's line: they cannot take the shift, and the bar is the reason. */
const barredLine = (
	memberProfileId: string,
	name: string,
	code: string
): NotAssignedPerson => ({
	memberProfileId,
	name,
	couldTake: false,
	reasons: [{ code, rule: null, constraintId: null, constraintName: null }],
});

/** The backend's bars, by the profile id the engine names people by; someone off the roster is left out. */
const barsByProfile = (
	backendList: CoverOptions,
	memberOf: (membershipId: string) => WhyNotMember | undefined
): Map<string, { name: string; code: string }> =>
	new Map(
		backendList.unavailable.flatMap((person) => {
			const code = BAR_CODES[person.reason];
			const member = memberOf(person.membershipId);
			if (code === undefined || !member?.displayName) return [];
			return [
				[member.memberProfileId, { name: member.displayName, code }] as const,
			];
		})
	);

/**
 * The engine's why-not list, its "on leave" corrected first
 * (`notAssignedLeave`), then each person the backend bars (not cleared, not
 * qualified for the post, not approved for the site, not to be deployed
 * there) given that bar as their only reason, and anyone barred the engine
 * left out added after the rest. `memberOf` finds a roster member by
 * membership id.
 */
export const notAssignedWithBars = (
	notAssigned: ReadonlyArray<NotAssignedPerson>,
	backendList: CoverOptions,
	memberOf: (membershipId: string) => WhyNotMember | undefined
): Array<NotAssignedPerson> => {
	const bars = barsByProfile(backendList, memberOf);
	const leaveCorrected = notAssignedWithLeaveCorrected(
		notAssigned,
		backendList,
		(membershipId) => memberOf(membershipId)?.memberProfileId
	);
	const listed = leaveCorrected.map((person) => {
		const bar = bars.get(person.memberProfileId);
		return bar
			? barredLine(person.memberProfileId, person.name, bar.code)
			: person;
	});
	const listedIds = new Set(
		notAssigned.map((person) => person.memberProfileId)
	);
	const leftOut = [...bars]
		.filter(([profileId]) => !listedIds.has(profileId))
		.map(([profileId, bar]) => barredLine(profileId, bar.name, bar.code));
	return [...listed, ...leftOut];
};
