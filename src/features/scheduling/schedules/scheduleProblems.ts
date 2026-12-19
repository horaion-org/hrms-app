/*
 * The words a schedule page shows while its schedule or its roster is not
 * shown yet, by the read's state; each is a key under `scheduling.detail`.
 */

/** Why a schedule isn't shown yet: loading, failed, or out of reach (absent or not readable alike). */
export const SCHEDULE_PROBLEMS = {
	pending: "loading",
	error: "loadFailed",
	hidden: "unavailable",
	missing: "unavailable",
} as const;

/** Why a generated schedule's roster isn't shown yet. */
export const ROSTER_PROBLEMS = {
	pending: "rosterLoading",
	error: "rosterFailed",
	hidden: "unavailable",
} as const;
