import type { SiteAssignment } from "@/features/sites/api";

/** Each assigned person's site code, by membership id. */
export const siteCodeByMembership = (
	assignments: ReadonlyArray<SiteAssignment>
): Record<string, string> =>
	Object.fromEntries(
		assignments.map((assignment) => [
			assignment.membershipId,
			assignment.siteCode,
		])
	);
