import { randomUUID } from "node:crypto";

import { ApiClient, expectStatus, rowsOf } from "./api";
import { createSchedule, generateAndWait, schedulePath } from "./schedules";
import { type Seed, WEEKS } from "./seed-data";

/**
 * Ids a route may name: one per department where the record belongs to a department, otherwise one for both.
 * `neverMade` names the path parameters given a random id because the matrix makes no such record.
 */
export type Fixtures = { perDepartment: Record<string, Record<"operations" | "support", string>>; single: Record<string, string>; neverMade: Set<string> };

/** Real records per department that the read routes name; created here when the seed does not have them. */
export async function prepareFixtures(admin: ApiClient, seed: Seed): Promise<Fixtures> {
	const memberIn = (key: string) => seed.members.find((member) => member.key === key)!.membershipId;
	const operationsMember = memberIn("p7");
	const supportMember = memberIn("p10");
	const supportSchedule = expectStatus(
		await admin.post(`~/branches/${seed.branchId}/departments/${seed.departments.support}/schedules`, {
			name: "Support matrix week",
			periodStart: "2029-01-22",
			includeLeave: true,
			allowOpenShifts: false,
			includedShiftIds: [seed.shifts.day],
			includedConstraintIds: [seed.constraints.day],
		}),
		201,
		"support schedule"
	).scheduleId;
	// A fresh day per run, so re-runs against the same database never overlap an earlier run's request.
	const leaveDate = new Date(Date.UTC(2027, 1, 1) + Math.floor(Math.random() * 600) * 86_400_000);
	while ([0, 6].includes(leaveDate.getUTCDay())) leaveDate.setUTCDate(leaveDate.getUTCDate() + 1);
	const leaveDay = leaveDate.toISOString().slice(0, 10);
	const leave = async (membershipId: string) =>
		expectStatus(
			await admin.post(`~/member-profiles/${membershipId}/leave-requests`, { leaveType: "ANNUAL", startDate: leaveDay, endDate: leaveDay, notes: "matrix" }),
			201,
			"matrix leave"
		).leaveRequestId;
	const note = async (membershipId: string) =>
		expectStatus(await admin.post(`~/member-profiles/${membershipId}/notes`, { body: "matrix note" }), 201, "note").noteId;
	const skill = expectStatus(await admin.post("~/skills", { name: `Matrix skill ${randomUUID().slice(0, 8)}`, category: "General", description: null, proficiencyScale: "NONE", tracksExpiry: false, validityMonths: null }), 201, "skill");
	// A flow left by an earlier, interrupted run is reused; whichever flow the matrix used is deleted at the end, since
	// an active flow on Support would turn every later Support publish into an approval request.
	const existingFlow = rowsOf((await admin.get("~/approval-flows")).data).find((candidate: any) => candidate.departmentId === seed.departments.support && candidate.name === "Matrix flow");
	const flow = existingFlow ?? expectStatus(
		await admin.post("~/approval-flows", {
			subjectType: "SCHEDULE_PUBLICATION",
			departmentId: seed.departments.support,
			name: "Matrix flow",
			steps: [{ label: "Check", rule: "KEY_HOLDERS", quorum: "ANY" }],
		}),
		201,
		"approval flow"
	);
	const assignments = rowsOf((await admin.get(`~/access-role-assignments?companyMembershipId=${seed.membershipIds.manager}`)).data);
	const imports = rowsOf((await admin.get("~/member-imports")).data);
	const notifications = rowsOf((await admin.get("~/me/notifications?page=0&size=5")).data);
	const leaveTypes = rowsOf((await admin.get("~/leave-types")).data);
	const termsEntries = (await admin.get(`~/member-profiles/${memberIn("p7")}/employment-terms`)).data;
	// A week of its own for each member, so the read of one week's availability has a record to find. Only part-timers
	// have one: the Operations member is the seed's, the Support member becomes one here (409 = an earlier run did it).
	const partTime = await admin.post(`~/member-profiles/${supportMember}/employment-terms`, { employmentTermsId: seed.termsIds.partTime, effectiveFrom: "2026-11-02", contractedWeekMinutes: null, contractedDayMinutes: null });
	if (partTime.status !== 409) expectStatus(partTime, 201, "part-time terms");
	for (const membershipId of [operationsMember, supportMember]) {
		const windows = [{ day: "MON", startTime: "07:00", endTime: "17:00" }];
		expectStatus(await admin.put(`~/member-profiles/${membershipId}/availability/weeks/${WEEKS.published}`, { windows }), 200, "availability week");
	}
	const annual = leaveTypes.find((type: any) => type.code === "ANNUAL");
	const limit = expectStatus(await admin.post("~/leave-headcount-limits", { maxPeopleOnLeave: 5, countedLeaveTypeIds: [annual?.leaveTypeId], actionWhenLimitReached: "ALLOW_WITH_WARNING" }), 201, "leave headcount limit");
	// Support's week is generated so its export has a roster. History keeps a deleted week only once it was generated.
	const generated = async (departmentId: string, scheduleId: string): Promise<string> => {
		const { status } = await generateAndWait(admin, seed, departmentId, scheduleId);
		if (status !== "GENERATED") throw new Error(`matrix week generation ended ${status}`);
		return scheduleId;
	};
	await generated(seed.departments.support, supportSchedule);
	const deletedSchedule = async (departmentId: string, shiftId: string, constraintId: string): Promise<string> => {
		const { scheduleId } = await createSchedule(admin, seed, departmentId, { name: "Matrix deleted week", periodStart: "2029-02-05", shiftIds: [shiftId], constraintIds: [constraintId] });
		await generated(departmentId, scheduleId);
		expectStatus(await admin.delete(schedulePath(seed, departmentId, scheduleId)), 204, "delete schedule");
		return scheduleId;
	};
	const neverMade = new Set(["runId", "instanceId", "offerId", "changeId"]);
	const madeOrRandom = (name: string, id: string | undefined) => {
		if (!id) neverMade.add(name);
		return id ?? randomUUID();
	};
	return {
		neverMade,
		perDepartment: {
		membershipId: { operations: operationsMember, support: supportMember },
		memberId: { operations: operationsMember, support: supportMember },
		scheduleId: { operations: seed.schedules.published, support: supportSchedule },
		leaveRequestId: { operations: await leave(operationsMember), support: await leave(supportMember) },
		noteId: { operations: await note(operationsMember), support: await note(supportMember) },
		jobTitleId: { operations: seed.jobTitles.officer, support: seed.jobTitles.agent },
		shiftId: { operations: seed.shifts.morning, support: seed.shifts.day },
		constraintId: { operations: seed.constraints.morning, support: seed.constraints.day },
		deletedScheduleId: {
			operations: await deletedSchedule(seed.departments.operations, seed.shifts.morning, seed.constraints.morning),
			support: await deletedSchedule(seed.departments.support, seed.shifts.day, seed.constraints.day),
		},
		},
		single: {
			skillId: skill.skillId ?? skill.id,
			flowId: flow.approvalFlowId ?? flow.flowId ?? flow.id,
			createdFlow: existingFlow ? "" : "yes",
			accessRoleId: seed.accessRoles.editor,
			accessRoleAssignmentId: madeOrRandom("accessRoleAssignmentId", assignments[0]?.accessRoleAssignmentId ?? assignments[0]?.assignmentId),
			importId: madeOrRandom("importId", imports[0]?.importId),
			notificationId: madeOrRandom("notificationId", notifications[0]?.notificationId ?? notifications[0]?.id),
			leaveTypeId: madeOrRandom("leaveTypeId", leaveTypes.find((type: any) => type.name === "Study leave")?.leaveTypeId),
			employmentTermsId: seed.termsIds.partTime,
			leaveHeadcountLimitId: limit.leaveHeadcountLimitId,
			workerLeaveRequestId: await leave(seed.membershipIds.worker),
			month: WEEKS.published.slice(0, 7),
			date: WEEKS.published,
			entryId: madeOrRandom("entryId", firstValue(termsEntries, "entryId")),
			policyConstraintId: seed.policyConstraintId,
			weekStartMonday: WEEKS.published,
			day: leaveDay,
			instanceId: randomUUID(),
			offerId: randomUUID(),
			changeId: randomUUID(),
			runId: randomUUID(),
		},
	};
}

export async function cleanFixtures(admin: ApiClient, fixtures: Fixtures): Promise<void> {
	await admin.delete(`~/approval-flows/${fixtures.single["flowId"]}`);
	await admin.delete(`~/leave-headcount-limits/${fixtures.single["leaveHeadcountLimitId"]}`);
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
