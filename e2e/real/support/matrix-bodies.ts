import type { ApiClient, ApiResult } from "./api";
import type { Role } from "./environment";
import type { Fixtures } from "./matrix-fixtures";
import { branchOf } from "./matrix-units";
import { importCsv } from "./people";
import type { DepartmentKey, Seed } from "./seed-data";
import { departmentPath, schedulePath } from "./schedules";
import { validBody } from "./valid-bodies";
import type { RouteDefinition } from "./permission-matrix";

export type BodyCheck = { role: Role; label: string; status: number; code: string; detail: string; reachedOtherUnit: boolean };

type Holder = "manager" | "manager2" | "worker";
/** Each holder's own department, and the one whose ids they put in the body. */
const PAIRS: Record<Holder, { own: DepartmentKey; other: DepartmentKey }> = {
	manager: { own: "operations", other: "support" },
	manager2: { own: "support", other: "operations" },
	worker: { own: "logistics", other: "operations" },
};

/**
 * Writes whose path the holder may use while the body names another unit: the guard lets them in, so only the service
 * can refuse. A 2xx counts as reaching the other unit, except where the answer reports row by row; there the admin
 * reads the other unit's record before and after.
 */
export async function checkOtherUnitInBody(input: { seed: Seed; fixtures: Fixtures; admin: ApiClient; clients: Record<Holder, ApiClient> }): Promise<BodyCheck[]> {
	const { seed, fixtures, admin } = input;
	const checks: BodyCheck[] = [];
	for (const role of Object.keys(PAIRS) as Holder[]) {
		const client = input.clients[role];
		const { own, other } = PAIRS[role];
		const idsOf = (department: DepartmentKey) => ({ ...fixtures.single, ...Object.fromEntries(Object.entries(fixtures.perDepartment).map(([name, ids]) => [name, ids[department]])) }) as Record<string, string>;
		const mine = idsOf(own);
		const theirs = idsOf(other);
		const unit = { branchId: branchOf(seed, own) };
		const department = departmentPath(unit, seed.departments[own]);
		const roster = schedulePath(unit, seed.departments[own], mine["scheduleId"]!);
		const bodyOf = (end: string, values: Record<string, string>) => validBody({ path: end } as RouteDefinition, values, seed);
		const add = (label: string, answer: ApiResult, reachedOtherUnit = answer.status < 300) => checks.push({ role, label, status: answer.status, code: answer.errorCode ?? "", detail: answer.body?.detail ?? "", reachedOtherUnit });

		const duration = { name: "Matrix reach", startTime: "09:00", endTime: "12:00" };
		const limit = { maxPeopleOnLeave: 3, countedLeaveTypeIds: [mine["leaveTypeId"]], actionWhenLimitReached: "ALLOW_WITH_WARNING" };
		add("leave duration for the other department", await client.post("~/leave-durations", { ...duration, appliesToDepartmentIds: [seed.departments[other]] }));
		add("leave duration for the whole company", await client.post("~/leave-durations", duration));
		add("headcount limit for the other department", await client.post("~/leave-headcount-limits", { ...limit, appliesToDepartmentIds: [seed.departments[other]] }));
		add("headcount limit for the other department's job title", await client.post("~/leave-headcount-limits", { ...limit, appliesToJobTitleIds: [theirs["jobTitleId"]] }));
		add("headcount limit for the whole company", await client.post("~/leave-headcount-limits", limit));

		const ownMember = seed.members.find((member) => member.membershipId === mine["membershipId"])!;
		add("move an own member to the other department", await client.put(`~/member-profiles/${ownMember.membershipId}`, { displayName: ownMember.name, email: ownMember.email, status: "ACTIVE", departmentId: seed.departments[other] }));

		const theirMember = `~/member-profiles/${theirs["membershipId"]}`;
		const unchanged = async (path: string, send: () => Promise<ApiResult>): Promise<[ApiResult, boolean]> => {
			const before = (await admin.get(path)).text;
			const answer = await send();
			return [answer, dataOf(before) !== dataOf((await admin.get(path)).text)];
		};
		add("bulk skill for the other department's member", ...(await unchanged(`${theirMember}/skills`, () => client.post(`~/skills/${mine["skillId"]}/assignments`, { membershipIds: [theirs["membershipId"]], notes: "matrix reach", overwrite: true }))));
		add("bulk employment terms for the other department's member", ...(await unchanged(`${theirMember}/employment-terms`, () => client.post(`~/employment-terms/${seed.termsIds.standard}/assignments`, { membershipIds: [theirs["membershipId"]], effectiveFrom: "2028-01-03", fromHireDate: false }))));

		const file = new FormData();
		const names = { operations: ["CEN", "Operations", "Security Officer"], support: ["CEN", "Support", "Support Agent"], logistics: ["NOR", "Logistics", "Delivery Driver"] }[other] as [string, string, string];
		file.append("file", new Blob([importCsv([{ name: "Nora Newcomer", email: "matrix-reach@example.com", branch: names[0], departmentName: names[1], jobTitle: names[2] }])], { type: "text/csv" }), "people.csv");
		const checked = await client.upload("~/member-imports/checks", file);
		add("import check with a row for the other department", checked, checked.data?.readyRows !== 0);

		add("constraint on the other department's shift and job title", await client.post(`${department}/constraints`, bodyOf("/constraints", theirs)));
		add("shift for the other department's job title", await client.post(`${department}/shifts`, bodyOf("/shifts", theirs)));
		add("schedule with the other department's shift", await client.post(`${department}/schedules`, bodyOf("/schedules", theirs)));
		const revision = (await admin.get(roster)).data.rosterRevision;
		const cells = [{ membershipId: theirs["membershipId"], day: "2029-01-08", kind: "WORK", shiftId: mine["shiftId"] }];
		add("roster change for the other department's member", await client.post(`${roster}/roster-changes/preview`, { expectedRevision: revision, cells }));
	}
	return checks;
}

/** The answer's data without its timestamp, so two reads can be compared. */
function dataOf(text: string): string {
	return JSON.stringify((JSON.parse(text) as { data: unknown }).data);
}
