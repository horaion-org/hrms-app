import type { RouteDefinition } from "./permission-matrix";
import { type Seed, WEEKS } from "./seed-data";

/**
 * A body that passes validation, per write route. An empty body can be refused (400) before the record's own scope
 * check, which proves nothing; the same call is then sent again with one of these, so only the scope check can refuse.
 * `values` holds the ids of the unit whose record is named. The first matching end of the path is used.
 */
type BodyFor = (values: Record<string, string>, seed: Seed) => unknown;

const DAY = WEEKS.published;
const LEAVE_DAY = "2029-03-05";
const revision = { expectedRevision: 0 };
const cellOf = (values: Record<string, string>) => ({ membershipId: values["membershipId"], day: DAY, kind: "WORK", shiftId: values["shiftId"] });
const change: BodyFor = (values) => ({ ...revision, cells: [cellOf(values)], remark: "matrix" });
const constraint: BodyFor = (values) => ({
	name: "Matrix rule",
	type: "SHIFT_STAFFING",
	requirement: "MUST",
	status: "ACTIVE",
	values: [
		{ field: "COMPARISON", value: "AT_LEAST" },
		{ field: "HEADCOUNT", value: "1" },
		{ field: "JOB_TITLE", value: values["jobTitleId"] },
		{ field: "SHIFT", value: values["shiftId"] },
	],
});
const shift: BodyFor = (values) => ({ name: "Matrix shift", group: "Core", colour: "#2563EB", startTime: "07:00", endTime: "15:00", days: ["MON"], jobTitleIds: [values["jobTitleId"]], unpaidBreakMinutes: 0, carriesOvertime: false });
const schedule: BodyFor = (values) => ({ name: "Matrix week", periodStart: "2029-06-04", includeLeave: true, allowOpenShifts: true, includedShiftIds: [values["shiftId"]], includedConstraintIds: [] });
const leave: BodyFor = () => ({ leaveType: "ANNUAL", startDate: LEAVE_DAY, endDate: LEAVE_DAY });
const terms: BodyFor = (values) => ({ employmentTermsId: values["employmentTermsId"], effectiveFrom: "2028-01-03" });
const windows: BodyFor = () => ({ windows: [{ day: "MON", startTime: "07:00", endTime: "17:00" }] });
const membership: BodyFor = (values) => ({ companyMembershipId: values["membershipId"], position: "EMPLOYEE", status: "ACTIVE" });
const branch: BodyFor = () => ({ name: "Matrix branch", code: "MTX", city: "Singapore", country: "SG", timeZone: "Asia/Singapore", status: "ACTIVE" });

const BODIES: [end: string, body: BodyFor][] = [
	["/schedules/{scheduleId}/cover-offers", (values) => ({ ...revision, cells: [cellOf(values)], optionKind: "OFF_DAY_SHIFT", rosterDate: DAY, send: true })],
	["/cover-options", (values) => ({ ...revision, shiftId: values["shiftId"], day: DAY })],
	["/repair-options", (values) => ({ ...revision, shiftId: values["shiftId"], day: DAY })],
	["/repair-warm-up", () => revision],
	["/roster-check", () => revision],
	["/undo/preview", () => revision],
	["/undo", () => ({ ...revision, remark: "matrix" })],
	["/roster-changes/preview", (values) => ({ ...revision, cells: [cellOf(values)] })],
	["/roster-changes", change],
	["/opening-balances", () => ({ openings: [] })],
	["/starting-days", () => ({ days: [] })],
	["/publication-withdrawal", () => ({ remark: "matrix" })],
	["/restoration", () => ({ replaceRostersInTheWay: false })],
	["/schedules/{scheduleId}/rejection", () => ({ reason: "matrix" })],
	["/schedules/{scheduleId}", schedule],
	["/schedules", schedule],
	["/schedule-dates/generation", () => ({ firstDay: "2029-06-04", lastDay: "2029-06-10", includeLeave: true, newWeeks: [] })],
	["/schedule-months/{month}/generation", () => ({ includeLeave: true, weeks: [DAY], newWeeks: [] })],
	["/decisions", () => ({ stepOrder: 1, decision: "REJECT", comment: "matrix" })],
	["/constraints/staffing-order", (values) => ({ constraintIds: [values["constraintId"]] })],
	["/constraints/{constraintId}", constraint],
	["/constraints", constraint],
	["/job-titles/{jobTitleId}", () => ({ name: "Matrix title", status: "ACTIVE" })],
	["/job-titles", () => ({ name: "Matrix title" })],
	["/shifts/{shiftId}", shift],
	["/shifts", shift],
	["/members/{departmentMembershipId}", membership],
	["/members/{branchMembershipId}", membership],
	["/members", membership],
	["/departments/{departmentId}", () => ({ name: "Matrix department", status: "ACTIVE" })],
	["/departments", () => ({ name: "Matrix department", initialHeadCompanyMembershipIds: [] })],
	["/branches/{branchId}", branch],
	["/leave-requests/approved", leave],
	["/leave-requests/{leaveRequestId}/rejection", () => ({ reason: "matrix" })],
	["/leave-requests/{leaveRequestId}/approval", () => ({ comment: "matrix" })],
	["/leave-requests/{leaveRequestId}/cancellation", () => ({ remark: "matrix" })],
	["/days/{day}/cancellation", () => ({ remark: "matrix" })],
	["/days/{day}/change", () => ({ leaveType: "ANNUAL", remark: "matrix" })],
	["/leave-requests/{leaveRequestId}", leave],
	["/leave-requests", leave],
	["/leave-durations/{leaveDurationId}", (values, seed) => ({ name: "Matrix morning", startTime: "09:00", endTime: "13:00", status: "ACTIVE", appliesToDepartmentIds: [departmentOf(values, seed)] })],
	["/leave-headcount-limits/{leaveHeadcountLimitId}", (values, seed) => ({ maxPeopleOnLeave: 4, appliesToDepartmentIds: [departmentOf(values, seed)], countedLeaveTypeIds: [values["leaveTypeId"]], actionWhenLimitReached: "ALLOW_WITH_WARNING" })],
	["/employment-terms/{entryId}", terms],
	["/member-profiles/{membershipId}/employment-terms", terms],
	["/notes/{noteId}", () => ({ body: "matrix" })],
	["/notes", () => ({ body: "matrix" })],
	["/shift-preferences/days/{date}", () => ({ shiftIds: [] })],
	["/member-profiles/{membershipId}/skills", () => ({ skills: [] })],
	["/availability", windows],
	["/availability/weeks/{weekStartMonday}", windows],
	["/member-profiles/{membershipId}", (values, seed) => ({ displayName: "Matrix Person", email: seed.members.find((member) => member.membershipId === values["membershipId"])?.email, status: "ACTIVE", departmentId: departmentOf(values, seed) })],
];

function departmentOf(values: Record<string, string>, seed: Seed): string | undefined {
	const member = seed.members.find((candidate) => candidate.membershipId === values["membershipId"]);
	return member && seed.departments[member.department];
}

/** The route's valid body, or undefined when none is listed (the call then stays inconclusive). */
export function validBody(route: RouteDefinition, values: Record<string, string>, seed: Seed): unknown {
	return BODIES.find(([end]) => route.path.endsWith(end))?.[1](values, seed);
}
