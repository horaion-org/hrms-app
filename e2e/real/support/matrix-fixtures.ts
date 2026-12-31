import { randomUUID } from "node:crypto";

import { ApiClient, expectStatus, rowsOf } from "./api";
import { branchOf, DEPARTMENT_KEYS } from "./matrix-units";
import { applyChange, readSchedule } from "./roster";
import { createSchedule, departmentPath, generateAndWait, schedulePath } from "./schedules";
import { type DepartmentKey, type Seed, WEEKS } from "./seed-data";

/**
 * Ids a route may name: one per department where the record belongs to a department, otherwise one for all.
 * `neverMade` names the path parameters given a random id because the matrix makes no such record.
 */
export type Fixtures = { perDepartment: Record<string, Record<DepartmentKey, string>>; single: Record<string, string>; neverMade: Set<string>; flowIds: string[] };

/** What each department's records are made from: a member who signs in nowhere, and the department's shifts. */
const MEMBER_KEYS: Record<DepartmentKey, string> = { operations: "p7", support: "p10", logistics: "p12" };
const APPROVAL_WEEK = "2029-01-22";
const DELETED_WEEK = "2029-02-05";

type DepartmentRecords = Record<
	| "membershipId" | "memberId" | "departmentMembershipId" | "branchMembershipId" | "scheduleId" | "deletedScheduleId" | "approvalScheduleId" | "changeId" | "offerId" | "instanceId"
	| "leaveRequestId" | "noteId" | "entryId" | "jobTitleId" | "shiftId" | "constraintId" | "accessRoleAssignmentId" | "leaveDurationId" | "leaveHeadcountLimitId",
	string
>;

/** Real records of every department that the routes name; created here when the seed does not have them. */
export async function prepareFixtures(admin: ApiClient, seed: Seed): Promise<Fixtures> {
	// A fresh day per run, so re-runs against the same database never overlap an earlier run's request.
	const leaveDate = new Date(Date.UTC(2027, 1, 1) + Math.floor(Math.random() * 600) * 86_400_000);
	while ([0, 6].includes(leaveDate.getUTCDay())) leaveDate.setUTCDate(leaveDate.getUTCDate() + 1);
	const leaveDay = leaveDate.toISOString().slice(0, 10);
	const leaveTypes = rowsOf((await admin.get("~/leave-types")).data);
	const annual = leaveTypes.find((type: any) => type.code === "ANNUAL");
	// The admin submits each roster for approval, so each department needs somebody else who may approve it.
	const approver = expectStatus(await admin.post("~/access-roles", { name: `Matrix approver ${randomUUID().slice(0, 8)}`, kind: "LOCAL", permissions: ["approval:read", "approval:decide", "schedule:read", "schedule:publish"] }), 201, "approver role");
	const skill = expectStatus(await admin.post("~/skills", { name: `Matrix skill ${randomUUID().slice(0, 8)}`, category: "General", description: null, proficiencyScale: "NONE", tracksExpiry: false, validityMonths: null }), 201, "skill");

	// Preferences are only taken for the coming weeks (SHIFT_PREFERENCE_DATE_OUT_OF_RANGE).
	const preferenceWeek = nextMonday();
	const flowIds: string[] = [];
	const records = {} as Record<DepartmentKey, DepartmentRecords>;
	for (const department of DEPARTMENT_KEYS) {
		const unit = { branchId: branchOf(seed, department) };
		const departmentId = seed.departments[department];
		const membershipId = seed.members.find((member) => member.key === MEMBER_KEYS[department])!.membershipId;
		const member = `~/member-profiles/${membershipId}`;
		const { jobTitleId, shiftId, constraintId } = unitIds(seed, department);

		const assignment = expectStatus(await admin.post(`${departmentPath(unit, departmentId)}/access-role-assignments`, { companyMembershipId: membershipId, accessRoleId: approver.accessRoleId }), 201, "assign approver");
		const rosters = await prepareRosters(admin, seed, department);
		flowIds.push(rosters.flowId);

		// Only part-timers have a week of their own (409 = the seed or an earlier run made them one).
		const partTime = await admin.post(`${member}/employment-terms`, { employmentTermsId: seed.termsIds.partTime, effectiveFrom: "2026-11-02", contractedWeekMinutes: null, contractedDayMinutes: null });
		if (partTime.status !== 409) expectStatus(partTime, 201, "part-time terms");
		expectStatus(await admin.put(`${member}/availability/weeks/${WEEKS.published}`, { windows: [{ day: "MON", startTime: "07:00", endTime: "17:00" }] }), 200, "availability week");
		expectStatus(await admin.post(`~/skills/${skill.skillId}/assignments`, { membershipIds: [membershipId], overwrite: false }), 200, "assign skill");
		expectStatus(await admin.put(`${member}/shift-preferences/days/${preferenceWeek}`, { shiftIds: [shiftId] }), 200, "shift preference");

		const membersOf = async (path: string) => rowsOf((await admin.get(`${path}/members?page=0&size=100`)).data);
		const duration = expectStatus(await admin.post("~/leave-durations", { name: `Matrix morning ${department}`, startTime: "09:00", endTime: "13:00", appliesToDepartmentIds: [departmentId] }), 201, "leave duration");
		const limit = expectStatus(await admin.post("~/leave-headcount-limits", { maxPeopleOnLeave: 5, appliesToDepartmentIds: [departmentId], countedLeaveTypeIds: [annual.leaveTypeId], actionWhenLimitReached: "ALLOW_WITH_WARNING" }), 201, "leave headcount limit");
		records[department] = {
			...rosters.ids,
			membershipId,
			memberId: membershipId,
			jobTitleId,
			shiftId,
			constraintId,
			departmentMembershipId: firstValue(await membersOf(departmentPath(unit, departmentId)), "departmentMembershipId")!,
			branchMembershipId: firstValue(await membersOf(`~/branches/${unit.branchId}`), "branchMembershipId")!,
			leaveRequestId: await requestLeave(admin, membershipId, leaveDay),
			noteId: expectStatus(await admin.post(`${member}/notes`, { body: `matrix note ${department}` }), 201, "note").noteId,
			entryId: (await admin.get(`${member}/employment-terms`)).data.history[0].id,
			accessRoleAssignmentId: assignment.accessRoleAssignmentId,
			leaveDurationId: duration.leaveDurationId,
			leaveHeadcountLimitId: limit.leaveHeadcountLimitId,
		};
	}

	const neverMade = new Set(["runId"]);
	const madeOrRandom = (name: string, id: string | undefined) => {
		if (!id) neverMade.add(name);
		return id ?? randomUUID();
	};
	const imports = rowsOf((await admin.get("~/member-imports")).data);
	const notifications = rowsOf((await admin.get("~/me/notifications?page=0&size=5")).data);
	const perDepartment = Object.fromEntries(
		(Object.keys(records.operations) as (keyof DepartmentRecords)[]).map((name) => [name, { operations: records.operations[name], support: records.support[name], logistics: records.logistics[name] }])
	);
	return {
		neverMade,
		flowIds,
		perDepartment,
		single: {
			skillId: skill.skillId,
			flowId: flowIds[0]!,
			accessRoleId: approver.accessRoleId,
			importId: madeOrRandom("importId", imports[0]?.importId),
			notificationId: madeOrRandom("notificationId", notifications[0]?.notificationId ?? notifications[0]?.id),
			leaveTypeId: madeOrRandom("leaveTypeId", leaveTypes.find((type: any) => type.name === "Study leave")?.leaveTypeId),
			employmentTermsId: seed.termsIds.partTime,
			workerLeaveRequestId: await requestLeave(admin, seed.membershipIds.worker, leaveDay),
			month: WEEKS.published.slice(0, 7),
			date: WEEKS.published,
			policyConstraintId: seed.policyConstraintId,
			weekStartMonday: WEEKS.published,
			preferenceWeek,
			day: leaveDay,
			runId: randomUUID(),
		},
	};
}

/**
 * The department's three rosters. The published week (Operations' is the seed's) has one shift's people taken off by
 * hand, which leaves it short, and an open offer to a member who is free. One week waits for approval, one is deleted.
 */
async function prepareRosters(admin: ApiClient, seed: Seed, department: DepartmentKey): Promise<{ flowId: string; ids: Pick<DepartmentRecords, "scheduleId" | "deletedScheduleId" | "approvalScheduleId" | "changeId" | "offerId" | "instanceId"> }> {
	const unit = { branchId: branchOf(seed, department) };
	const departmentId = seed.departments[department];
	const { shiftId, constraintId } = unitIds(seed, department);
	const generated = async (name: string, periodStart: string): Promise<string> => {
		const { scheduleId } = await createSchedule(admin, unit, departmentId, { name: `Matrix ${name} ${department}`, periodStart, shiftIds: [shiftId], constraintIds: [constraintId], allowOpenShifts: true });
		const { status } = await generateAndWait(admin, unit, departmentId, scheduleId);
		if (status !== "GENERATED") throw new Error(`matrix ${name} week of ${department} ended ${status}`);
		return scheduleId;
	};

	let published = seed.schedules.published;
	if (department !== "operations") {
		published = await generated("published", WEEKS.published);
		expectStatus(await admin.post(`${schedulePath(unit, departmentId, published)}/approval`), 200, "publish");
	}
	const path = schedulePath(unit, departmentId, published);
	const roster = expectStatus(await admin.get(`${path}/assignments`), 200, "assignments");
	// The shift with the fewest people that day, all of them taken off, so it is short whatever the engine rostered. The
	// offer goes to somebody who signs in nowhere and is free that day once they are off.
	const crews = new Map<string, any[]>();
	for (const row of roster.filter((candidate: any) => candidate.shift)) {
		const shiftDay = `${row.day} ${row.shift.shiftId}`;
		crews.set(shiftDay, [...(crews.get(shiftDay) ?? []), row]);
	}
	const offerable = new Set(seed.members.filter((member) => !member.role && member.key !== "p7").map((member) => member.membershipId));
	const freeMember = (crew: any[]): string | undefined =>
		roster.find((row: any) => row.day === crew[0].day && offerable.has(row.member.membershipId) && (!row.shift || row.shift.shiftId === crew[0].shift.shiftId))?.member.membershipId;
	const [crew] = [...crews.values()].filter(freeMember).sort((first, second) => first.length - second.length);
	if (!crew) throw new Error(`no shift of ${department} can be left short and offered`);
	const { day, shift } = crew[0];
	// A part-timer's day off takes no day type, and none of their days on the roster has one.
	const isPartTimer = (membershipId: string) => !roster.some((row: any) => row.member.membershipId === membershipId && row.dayType);
	const daysOff = crew.map(({ member }) => ({ membershipId: member.membershipId, day, kind: "OFF" as const, ...(isPartTimer(member.membershipId) ? {} : { dayType: "OFF" }) }));
	const { applied } = await applyChange(admin, unit, departmentId, published, daysOff, "Matrix day off");
	const { changeId } = expectStatus(applied, 201, "roster change");
	const { rosterRevision } = await readSchedule(admin, unit, departmentId, published);
	// A shift counts as short once the roster check has looked at the changed roster.
	expectStatus(await admin.post(`${path}/roster-check`, { expectedRevision: rosterRevision }), 200, "roster check");
	const offer = expectStatus(
		await admin.post(`${path}/cover-offers`, {
			optionKind: "OFF_DAY_SHIFT",
			rosterDate: day,
			expectedRevision: rosterRevision,
			cells: [{ membershipId: freeMember(crew), day, kind: "WORK", shiftId: shift.shiftId }],
			remark: "Matrix offer",
			checksFingerprint: null,
			send: true,
		}),
		201,
		"cover offer"
	);

	const deleted = await generated("deleted", DELETED_WEEK);
	expectStatus(await admin.delete(schedulePath(unit, departmentId, deleted)), 204, "delete schedule");

	const waiting = await generated("approval", APPROVAL_WEEK);
	const flow = expectStatus(
		await admin.post("~/approval-flows", { subjectType: "SCHEDULE_PUBLICATION", departmentId, name: `Matrix flow ${department}`, steps: [{ label: "Check", rule: "KEY_HOLDERS", quorum: "ANY" }] }),
		201,
		"approval flow"
	);
	expectStatus(await admin.post(`${schedulePath(unit, departmentId, waiting)}/approval`), 200, "submit for approval");
	const instance = rowsOf((await admin.get(`~/approval-instances?subjectType=SCHEDULE_PUBLICATION&subjectId=${waiting}`)).data)[0];
	return {
		flowId: flow.approvalFlowId,
		ids: { scheduleId: published, deletedScheduleId: deleted, approvalScheduleId: waiting, changeId, offerId: offer.offerId, instanceId: instance.approvalInstanceId },
	};
}

function unitIds(seed: Seed, department: DepartmentKey): { jobTitleId: string; shiftId: string; constraintId: string } {
	return {
		operations: { jobTitleId: seed.jobTitles.officer, shiftId: seed.shifts.morning, constraintId: seed.constraints.morning },
		support: { jobTitleId: seed.jobTitles.agent, shiftId: seed.shifts.day, constraintId: seed.constraints.day },
		logistics: { jobTitleId: seed.jobTitles.driver, shiftId: seed.shifts.delivery, constraintId: seed.constraints.delivery },
	}[department];
}

function nextMonday(): string {
	const date = new Date();
	date.setUTCDate(date.getUTCDate() + ((8 - date.getUTCDay()) % 7 || 7));
	return date.toISOString().slice(0, 10);
}

async function requestLeave(admin: ApiClient, membershipId: string, day: string): Promise<string> {
	const request = await admin.post(`~/member-profiles/${membershipId}/leave-requests`, { leaveType: "ANNUAL", startDate: day, endDate: day, notes: "matrix" });
	return expectStatus(request, 201, "matrix leave").leaveRequestId;
}

/** Ends what would change how later specs publish or request leave: open approvals, their flows, and the limits. */
export async function cleanFixtures(admin: ApiClient, fixtures: Fixtures): Promise<void> {
	for (const instanceId of Object.values(fixtures.perDepartment["instanceId"]!)) expectStatus(await admin.post(`~/approval-instances/${instanceId}/cancellation`, { reason: "matrix done" }), 200, "cancel approval");
	for (const flowId of fixtures.flowIds) expectStatus(await admin.delete(`~/approval-flows/${flowId}`), 204, "delete flow");
	for (const limitId of Object.values(fixtures.perDepartment["leaveHeadcountLimitId"]!)) expectStatus(await admin.delete(`~/leave-headcount-limits/${limitId}`), 204, "delete limit");
	for (const durationId of Object.values(fixtures.perDepartment["leaveDurationId"]!)) expectStatus(await admin.delete(`~/leave-durations/${durationId}`), 204, "delete duration");
}

function firstValue(value: any, key: string): string | undefined {
	if (!value || typeof value !== "object") return undefined;
	if (typeof value[key] === "string") return value[key];
	for (const child of Object.values(value)) {
		const found = firstValue(child, key);
		if (found) return found;
	}
	return undefined;
}
