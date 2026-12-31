import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { ApiClient, expectStatus, rowsOf } from "./support/api";
import { queryRows } from "./support/database";
import { COMPANY_A_ROLES, readAccounts, type Role, RUN_DIRECTORY } from "./support/environment";
import {
	bindPath,
	type CallTarget,
	type Expectation,
	expectedOutcome,
	type Grants,
	grantsFor,
	judge,
	type RouteDefinition,
	type Verdict,
} from "./support/permission-matrix";
import { addDays, readSeed, type Seed, WEEKS } from "./support/seed-data";
import { ROLE_KEYS } from "./support/roles";
import { createSchedule, generateAndWait, schedulePath } from "./support/schedules";
import { actual } from "./support/ui";

/**
 * E2E-PM: the permission matrix. Every company route in the backend (extracted from the controllers into
 * run/routes.json by tools/extract_routes.py) is called as every user type, per department variant, and judged
 * against the expected answer of its guard. An admitted write changes nothing: it stops at an empty body ({}), an empty
 * upload, or a random id for the record it would act on. A write that must be refused names the real record, since a
 * 404 for a random id would prove nothing. A route no admitted caller got a real answer from is listed as not tested.
 * Results: run/matrix-results.json and run/matrix.md.
 */

const ROUTES_FILE = process.env["E2E_ROUTES_FILE"] ?? `${RUN_DIRECTORY}/run/routes.json`;
const CATALOG_KEYS: string[] = (
	JSON.parse(
		readFileSync(process.env["E2E_CATALOG_FILE"] ?? `${RUN_DIRECTORY}/run/permission-catalog.json`, "utf8")
	) as { permissions: { key: string }[] }
).permissions.map((entry) => entry.key);

type Variant = "operations" | "support" | "mismatch" | "company-b";
type MatrixRow = {
	route: string;
	method: string;
	key: string;
	mode: string;
	variant: Variant;
	role: Role;
	url: string;
	expected: Expectation;
	status: number;
	verdict: Verdict;
	note?: string;
};

test.describe.configure({ mode: "serial" });
test.setTimeout(1_800_000);

test("E2E-PM-001 every route × every user type answers as its guard says", async () => {
	const seed = readSeed();
	const accounts = readAccounts();
	const routes = JSON.parse(readFileSync(ROUTES_FILE, "utf8")) as RouteDefinition[];
	const clients = {} as Record<Role, ApiClient>;
	for (const role of [...COMPANY_A_ROLES, "ownerB" as Role]) {
		clients[role] = await ApiClient.signIn(accounts.emails[role], accounts.password);
	}
	const subjects = Object.fromEntries(Object.entries(clients).map(([role, client]) => [role, client.subject()]));
	const admin = clients.admin.withCompany(seed.companyId);
	const fixtures = await prepareFixtures(admin, seed);
	const grants = roleGrants(seed);
	const startedAt = new Date().toISOString();

	const rows: MatrixRow[] = [];
	const companyRoutes = routes.filter((route) => route.path.includes("{companyId}"));
	for (const route of companyRoutes) {
		for (const variant of variantsFor(route)) {
			const binding = bindingFor(route, variant, seed, fixtures);
			if (!binding || hasUnfilledValue(binding.url)) continue;
			// Company B's owner also calls company A's own routes (every method): a non-member must be refused.
			const callers: Role[] = variant === "company-b" ? ["ownerB", "admin"] : variant === "operations" ? [...COMPANY_A_ROLES, "ownerB"] : COMPANY_A_ROLES;
			for (const role of callers) {
				const isMember = variant === "company-b" ? role === "ownerB" : role !== "ownerB";
				const expected =
					variant === "company-b"
						? role === "ownerB"
							? binding.foreignIds
								? "HIDE"
								: "PASS"
							: "REFUSE"
						: !isMember
							? "REFUSE"
							: variant === "mismatch"
							? mismatchExpectation(route)
							: (meRecordExpectation(route, role, binding.department) ?? expectedOutcome(route, grants[role], isMember, binding.target));
				const mustBeRefused = expected === "REFUSE" || expected === "HIDE";
				const url = mustBeRefused ? binding.realRecordUrl : binding.url;
				const recordExists = binding.recordExists && (mustBeRefused || url === binding.realRecordUrl);
				const status = await call(clients[role], route, url);
				const key = typeof route.guard === "object" ? route.guard.key : String(route.guard);
				const heldElsewhere = typeof route.guard === "object" && (grants[role][route.guard.key] ?? []).length > 0;
				rows.push({
					route: route.path.replace("/api/v1/companies/{companyId}", "~"),
					method: route.method,
					key,
					mode: typeof route.guard === "object" ? route.guard.target : String(route.guard),
					variant,
					role,
					url,
					expected,
					status: status.status,
					verdict: status.leak ? "LEAK" : judge(expected, status.status, route.method, heldElsewhere, recordExists),
					note: status.leak ? `body names ${status.leak}` : undefined,
				});
			}
		}
	}

	// Routes outside a company (/api/v1/me...): every signed-in user type is admitted.
	for (const route of routes.filter((candidate) => candidate.path.startsWith("/api/v1/me") && candidate.method === "GET")) {
		for (const role of COMPANY_A_ROLES) {
			const status = await call(clients[role], route, route.path);
			rows.push({ route: route.path, method: route.method, key: String(route.guard), mode: "SIGNED_IN", variant: "operations", role, url: route.path, expected: "PASS", status: status.status, verdict: judge("PASS", status.status, "GET", false, true) });
		}
	}

	// Every 403 must have left a DENIED audit row naming the caller, the endpoint and the method.
	const denied = queryRows(`SELECT actor_sub, detail FROM audit_events WHERE outcome = 'DENIED' AND occurred_at >= '${startedAt}'`);
	// The audit trail caps each detail value at 255 characters (AuditDetailValues), so long endpoints match by prefix.
	const deniedEntries = denied.map((row) => {
		const detail = JSON.parse(row["detail"] || "{}") as { http_method?: string; endpoint?: string };
		return { actor: row["actor_sub"], method: detail.http_method, endpoint: detail.endpoint ?? "" };
	});
	const unaudited = rows.filter(
		(row) =>
			row.status === 403 &&
			!deniedEntries.some(
				(entry) => entry.actor === subjects[row.role] && entry.method === row.method && (row.url.split("?")[0] ?? "").startsWith(entry.endpoint) && entry.endpoint.length > 0
			)
	);

	writeResults(rows, unaudited, routes);
	await cleanFixtures(admin, fixtures);

	const failures = rows.filter((row) => !["OK", "INCONCLUSIVE", "NOT_TESTED"].includes(row.verdict));
	expect.soft(unaudited.map((row) => `${row.role} ${row.method} ${row.url}`), "403s without a DENIED audit row").toEqual([]);
	expect(failures.map((row) => `${row.verdict} ${row.role} ${row.method} ${row.route} [${row.variant}] expected ${row.expected} got ${row.status}`)).toEqual([]);
});

/** The grants each user type holds in company A, mirroring the seed's role assignments. */
function roleGrants(seed: Seed): Record<Role, Grants> {
	const operations = { kind: "department" as const, departmentId: seed.departments.operations };
	const support = { kind: "department" as const, departmentId: seed.departments.support };
	return {
		admin: grantsFor(CATALOG_KEYS, { kind: "company" }),
		manager: grantsFor(ROLE_KEYS.manager, operations),
		manager2: grantsFor(ROLE_KEYS.manager2, support),
		editor: grantsFor(ROLE_KEYS.editor, operations),
		approver: grantsFor(ROLE_KEYS.approver, operations),
		hr: grantsFor(ROLE_KEYS.hr, { kind: "company" }),
		worker: {},
		ownerB: {},
	};
}

/** Department routes run once per department; record routes once per department of the record; plus isolation. */
function variantsFor(route: RouteDefinition): Variant[] {
	const params = route.path.match(/\{(\w+)\}/g) ?? [];
	const variants: Variant[] = ["operations"];
	const departmentBound = needsDepartmentInQuery(route) || params.some((param) => ["{departmentId}", "{membershipId}", "{leaveRequestId}", "{scheduleId}", "{memberId}"].includes(param));
	if (departmentBound) variants.push("support");
	const hasChildOfDepartment = route.path.includes("{departmentId}/") && /\{(scheduleId|shiftId|constraintId|jobTitleId|memberId)\}/.test(route.path);
	if (hasChildOfDepartment) variants.push("mismatch");
	if (route.method === "GET") variants.push("company-b");
	return variants;
}

/**
 * The binding for a mismatched path (Support's department with an Operations child): nobody may read Operations'
 * record through Support's path. Admin and Support's manager get 404; anyone without a Support grant gets 403.
 */
function mismatchExpectation(route: RouteDefinition): Expectation {
	if (typeof route.guard !== "object") return "EITHER";
	return "HIDE";
}

/**
 * Ids a route may name: one per department where the record belongs to a department, otherwise one for both.
 * `neverMade` names the path parameters given a random id because the matrix makes no such record.
 */
type Fixtures = { perDepartment: Record<string, Record<"operations" | "support", string>>; single: Record<string, string>; neverMade: Set<string> };

/** Real records per department that the read routes name; created here when the seed does not have them. */
async function prepareFixtures(admin: ApiClient, seed: Seed): Promise<Fixtures> {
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

async function cleanFixtures(admin: ApiClient, fixtures: Fixtures): Promise<void> {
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

/** Paths that end in a collection (or its preview / approved-record form): a POST there creates, it acts on no record. */
const COLLECTION_CREATE = /\/(leave-requests(\/approved)?|notes|skills|employment-terms|assignments|members|member-profiles|cover-offers|roster-changes(\/preview)?|access-role-assignments|job-titles|shifts|constraints|departments|schedules|changes|decisions)$/;

const QUERY_DEFAULTS: Record<string, string> = {
	periodStart: WEEKS.published,
	startDate: WEEKS.published,
	endDate: addDays(WEEKS.published, 6),
	firstDay: WEEKS.published,
	lastDay: addDays(WEEKS.published, 6),
	leaveType: "ANNUAL",
	subjectType: "SCHEDULE_PUBLICATION",
	page: "0",
	size: "5",
	audience: "PERSONAL",
};

/** Routes whose `from` and `to` are months (yyyy-MM); every other range is in days. */
const MONTH_RANGE = /\/(schedule-months|reports\/overtime)$/;

function needsDepartmentInQuery(route: RouteDefinition): boolean {
	return route.query.some((parameter) => parameter.required && parameter.name === "departmentId");
}

/** The route's required query, filled from the path's ids and the defaults. */
function requiredQuery(route: RouteDefinition, values: Record<string, string>): string {
	const [from, to] = MONTH_RANGE.test(route.path) ? [WEEKS.published.slice(0, 7), WEEKS.published.slice(0, 7)] : [WEEKS.published, addDays(WEEKS.published, 6)];
	const queryValues: Record<string, string | undefined> = {
		...QUERY_DEFAULTS,
		from,
		to,
		subjectId: values["scheduleId"],
		companyMembershipId: values["membershipId"],
		departmentId: values["departmentId"],
		weekStartMonday: WEEKS.published,
	};
	const names = route.query.filter((parameter) => parameter.required).map((parameter) => parameter.name);
	return names.length ? `?${names.map((name) => `${name}=${queryValues[name]}`).join("&")}` : "";
}

/** A path id or query value the matrix has nothing for: the route is not called and is listed as not tested. */
function hasUnfilledValue(url: string): boolean {
	return url.includes("{") || url.includes("undefined");
}

/**
 * Ids for one call. `realRecordUrl` names the record itself, for reads and for callers who must be refused. `url` is
 * the same for a read; for a write it names a random record, so nothing changes when admitted. Where the matrix made
 * no such record (`recordExists` false) both name the random one.
 */
type Binding = { url: string; realRecordUrl: string; recordExists: boolean; target: CallTarget; foreignIds: boolean; department: "operations" | "support" };

function bindingFor(route: RouteDefinition, variant: Variant, seed: Seed, fixtures: Fixtures): Binding | null {
	if (route.method === "DELETE" && route.body === "json") return null;
	const department: "operations" | "support" = variant === "support" ? "support" : "operations";
	const values: Record<string, string> = {
		companyId: variant === "company-b" ? seed.companyB.companyId : seed.companyId,
		branchId: seed.branchId,
		departmentId: variant === "mismatch" ? seed.departments.support : seed.departments[department],
		...fixtures.single,
	};
	for (const [name, perDepartment] of Object.entries(fixtures.perDepartment)) values[name] = perDepartment[department];
	if (route.path.includes("scheduling-policy/constraints/{constraintId}")) values["constraintId"] = fixtures.single["policyConstraintId"] ?? "";
	if (route.path.includes("/deleted-schedules/")) values["scheduleId"] = values["deletedScheduleId"] ?? "";
	if (route.path.includes("/me/leave-requests/")) values["leaveRequestId"] = fixtures.single["workerLeaveRequestId"] ?? "";
	values["companyMembershipId"] = values["membershipId"] ?? "";
	values["subjectId"] = values["scheduleId"] ?? "";

	const params = [...route.path.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? "");
	const leaf = params[params.length - 1] ?? "";
	const query = requiredQuery(route, values);
	const realRecordUrl = bindPath(route.path, values) + query;
	// A write on a record acts on a random id of that record (admitted → 404, nothing changes); only a create on a
	// collection keeps the real parent ids and sends an empty body, which validation refuses (admitted → 400). A day,
	// week or month is no record id: with a body it is refused by validation, without one it names a week nobody set.
	const isWrite = route.method !== "GET";
	const createsInCollection = isWrite && route.method === "POST" && route.body !== null && COLLECTION_CREATE.test(route.path);
	const isPeriod = ["day", "date", "month", "weekStartMonday"].includes(leaf);
	if (isWrite && isPeriod && route.body === null) values[leaf] = WEEKS.draft;
	const record = isPeriod ? params.filter((param) => param.endsWith("Id")).pop() : leaf;
	const isUnit = ["companyId", "branchId", "departmentId"].includes(record ?? "") || (isPeriod && record === "membershipId");
	if (isWrite && !createsInCollection && record && !isUnit) values[record] = randomUUID();
	const url = bindPath(route.path, values) + query;
	const hasRealRecord = !hasUnfilledValue(realRecordUrl);
	const recordParams = params.filter((param) => !["companyId", "branchId", "departmentId"].includes(param));
	const target: CallTarget = {
		// A department named in a required query (`?departmentId=`) is the guard's target as one in the path is.
		pathDepartmentId: route.path.includes("{departmentId}") || needsDepartmentInQuery(route) ? (values["departmentId"] ?? null) : null,
		pathBranchOnly: route.path.includes("{branchId}") && !route.path.includes("{departmentId}"),
		recordDepartmentId: recordParams.some((param) => ["membershipId", "leaveRequestId", "scheduleId", "memberId", "noteId"].includes(param)) ? seed.departments[department] : null,
		namesRecord: recordParams.length > 0,
	};
	// The member import's id names no organisation import, and no signed-in user type is a part-timer with a week set.
	const isNeverMade = /\/(organisation-imports\/\{importId\}|me\/availability\/weeks\/)/.test(route.path) || params.some((param) => fixtures.neverMade.has(param));
	const recordExists = hasRealRecord && !isNeverMade;
	const foreignIds = variant === "company-b" && (params.length > 1 || needsDepartmentInQuery(route));
	return { url, realRecordUrl: hasRealRecord ? realRecordUrl : url, recordExists, target, foreignIds, department };
}

/**
 * /me routes that name a record: only its owner may read it. The leave request is the worker's, the notification the
 * admin's, and the published roster lists Operations' staff only.
 */
function meRecordExpectation(route: RouteDefinition, role: Role, department: "operations" | "support"): Expectation | null {
	if (!route.path.includes("/me/") || !/\{(leaveRequestId|notificationId|scheduleId|instanceId|offerId)\}/.test(route.path)) return null;
	if (route.path.includes("{notificationId}")) return role === "admin" ? "PASS" : "HIDE";
	if (route.path.includes("{scheduleId}")) {
		const operationsStaff: Role[] = ["manager", "editor", "approver", "worker"];
		return department === "operations" && operationsStaff.includes(role) ? "PASS" : "HIDE";
	}
	if (route.path.includes("{leaveRequestId}")) return role === "worker" ? "PASS" : "HIDE";
	return "HIDE";
}

const COMPANY_B_MARKERS = (seed: Seed) => [seed.companyB.companyId, seed.companyB.branchId, seed.companyB.departmentId, seed.companyB.memberMembershipId, "E2E Other Co", "Bo Patroller", "Harbour"];
const COMPANY_A_MARKERS = (seed: Seed) => [seed.companyId, seed.branchId, seed.departments.operations, seed.departments.support, "E2E Security Co", "Wan Worker", "Operations"];

/** Sends one call and scans a successful body for the other company's identifiers. */
async function call(client: ApiClient, route: RouteDefinition, url: string): Promise<{ status: number; leak?: string }> {
	const seed = readSeed();
	const scoped = new ApiClient((client as any).accessToken, undefined);
	let result;
	if (route.method === "GET") result = await scoped.get(url);
	else if (route.body === "multipart") result = await scoped.upload(url, new FormData());
	else if (route.body === "json") result = await (scoped as any)[route.method.toLowerCase()](url, {});
	else result = await (scoped as any)[route.method.toLowerCase()](url);
	if (result.status >= 200 && result.status < 300) {
		const isCompanyB = url.includes(seed.companyB.companyId);
		const markers = isCompanyB ? COMPANY_A_MARKERS(seed) : COMPANY_B_MARKERS(seed);
		const leak = markers.find((marker) => result.text.includes(marker));
		return { status: result.status, leak };
	}
	return { status: result.status };
}

/** Writes the matrix as JSON and as a route × role markdown table for the report. */
function writeResults(rows: MatrixRow[], unaudited: MatrixRow[], routes: RouteDefinition[]): void {
	const roles = [...COMPANY_A_ROLES, "ownerB"];
	const cell = (row?: MatrixRow) => (row ? `${short(row.expected)}/${row.status}${row.verdict === "OK" ? "" : row.verdict === "INCONCLUSIVE" ? " ?" : row.verdict === "NOT_TESTED" ? " –" : ` **${row.verdict}**`}` : "");
	const groups = new Map<string, MatrixRow[]>();
	for (const row of rows) {
		const id = `${row.method} ${row.route} [${row.variant}]`;
		groups.set(id, [...(groups.get(id) ?? []), row]);
	}
	const lines = [
		`| Route [variant] | Key (mode) | ${roles.join(" | ")} |`,
		`|---|---|${roles.map(() => "---").join("|")}|`,
		...[...groups.entries()].map(([id, group]) => `| ${id} | ${group[0]?.key} (${group[0]?.mode}) | ${roles.map((role) => cell(group.find((row) => row.role === role))).join(" | ")} |`),
	];
	const companyRoutes = routes.filter((route) => route.path.includes("{companyId}") || route.path.startsWith("/api/v1/me"));
	const nameOf = (route: RouteDefinition) => `${route.method} ${route.path.replace("/api/v1/companies/{companyId}", "~")}`;
	const tested = new Set(rows.filter(showsAdmission).map((row) => `${row.method} ${row.route}`));
	const notTested = [...new Set(companyRoutes.map(nameOf))].filter((name) => !tested.has(name));
	const summary = [
		`Routes in the backend: ${routes.length}; company and /me routes: ${companyRoutes.length}; tested: ${tested.size}; calls: ${rows.length}.`,
		`Verdicts: ${JSON.stringify(rows.reduce((counts: Record<string, number>, row) => ({ ...counts, [row.verdict]: (counts[row.verdict] ?? 0) + 1 }), {}))}.`,
		`403s without a DENIED audit row: ${unaudited.length}.`,
		`Not tested (no caller who should be admitted got a real answer): ${notTested.join("; ") || "none"}.`,
		"Cell = expected/actual status. P = pass, R = refuse (403/404), H = hide (404 or 403, no data), E = either. ? = admitted past the guard but stopped by validation before the record-level scope check (inconclusive, not a leak). – = not tested: the record does not exist, or the values were refused.",
	];
	writeFileSync(`${RUN_DIRECTORY}/run/matrix-results.json`, JSON.stringify({ rows, unaudited, notTested }, null, 1));
	writeFileSync(`${RUN_DIRECTORY}/run/matrix.md`, [...summary, "", ...lines].join("\n"));
}

/** Whether the row proves the route lets someone in: a read that answered, or a write that got past the guard. */
function showsAdmission(row: MatrixRow): boolean {
	return row.expected === "PASS" && row.verdict === "OK" && (row.method !== "GET" || row.status < 300);
}

function short(expected: Expectation): string {
	return { PASS: "P", REFUSE: "R", HIDE: "H", EITHER: "E" }[expected];
}

/**
 * E2E-PM-002: lists are filtered to the caller's scope. Every company-level list route (no record or unit in the
 * path, date ranges included) is read as each department-scoped user type, and every departmentId in the answer must be a
 * department where that user holds the route's key.
 */
test("E2E-PM-002 company-level lists only return the caller's departments", async () => {
	const seed = readSeed();
	const accounts = readAccounts();
	const routes = JSON.parse(readFileSync(ROUTES_FILE, "utf8")) as RouteDefinition[];
	const grants = roleGrants(seed);
	const lists = routes.filter(
		(route) =>
			route.method === "GET" &&
			typeof route.guard === "object" &&
			/^\/api\/v1\/companies\/\{companyId\}(\/[\w-]+){1,2}$/.test(route.path) &&
			!route.query.some((parameter) => parameter.required && ["departmentId", "subjectId"].includes(parameter.name))
	);
	const findings: string[] = [];
	const checked: string[] = [];
	for (const role of ["manager", "manager2", "editor", "approver", "hr", "worker"] as Role[]) {
		const client = (await ApiClient.signIn(accounts.emails[role], accounts.password)).withCompany(seed.companyId);
		for (const route of lists) {
			const key = (route.guard as { key: string }).key;
			const scopes = grants[role][key] ?? [];
			if (scopes.some((scope) => scope.kind === "company")) continue;
			const allowed = new Set(scopes.map((scope) => (scope.kind === "department" ? scope.departmentId : "")));
			const result = await client.get(route.path.replace("/api/v1/companies/{companyId}", "~") + requiredQuery(route, { membershipId: seed.membershipIds.manager }));
			// A file (an export, a template) has no JSON to look through.
			if (result.status !== 200 || !result.body) continue;
			checked.push(`${role} ${route.path}`);
			const foreign = [...collectValues(result.body, "departmentId")].filter((id) => [seed.departments.operations, seed.departments.support].includes(id) && !allowed.has(id));
			if (foreign.length) findings.push(`${role} GET ${route.path} returned rows of department(s) ${[...new Set(foreign)].join(", ")}`);
		}
	}
	writeFileSync(`${RUN_DIRECTORY}/run/list-scope.json`, JSON.stringify({ checked, findings }, null, 1));
	expect(findings).toEqual([]);
});

function collectValues(value: any, key: string, found: Set<string> = new Set()): Set<string> {
	if (Array.isArray(value)) value.forEach((item) => collectValues(item, key, found));
	else if (value && typeof value === "object") {
		for (const [name, child] of Object.entries(value)) {
			if (name === key && typeof child === "string") found.add(child);
			else collectValues(child, key, found);
		}
	}
	return found;
}

/** The role API's refusal when a write key comes without its read key. */
const PREREQUISITE_MISSING = "INVALID_ACCESS_ROLE_PERMISSIONS";

/** Write keys whose read key ADR-0048 makes mandatory, each paired with that read key. */
const WRITE_WITHOUT_READ: [write: string, read: string][] = [
	["schedule:update", "schedule:read"],
	["schedule:edit_shift", "schedule:read"],
	["leave_request:review", "leave_request:read"],
	["leave_type:update", "leave_type:read"],
	["approval:decide", "approval:read"],
];

test("E2E-PM-003 a write key cannot be granted without its read key (ADR-0048), on create or on update", async ({}, testInfo) => {
	const seed = readSeed();
	const accounts = readAccounts();
	const admin = (await ApiClient.signIn(accounts.emails.admin, accounts.password)).withCompany(seed.companyId);
	const lines: string[] = [];
	const failures: string[] = [];
	for (const [write, read] of WRITE_WITHOUT_READ) {
		const name = `Prereq ${randomUUID().slice(0, 8)}`;
		// A company role, so only the missing read key can refuse (every role names its kind, ADR-0049).
		const refused = await admin.post("~/access-roles", { name, kind: "COMPANY", permissions: [write] });
		lines.push(`${write} alone → ${refused.status} ${refused.errorCode ?? ""}`);
		if (refused.status !== 400 || refused.errorCode !== PREREQUISITE_MISSING) failures.push(`${write} without ${read} → ${refused.status} ${refused.errorCode ?? ""}`);
		if (refused.status === 201) await admin.delete(`~/access-roles/${refused.data?.accessRoleId}`);
	}
	// Control: the same key with its read key is accepted; then an update that drops the read key is refused.
	const control = await admin.post("~/access-roles", { name: `Prereq ${randomUUID().slice(0, 8)}`, kind: "COMPANY", permissions: ["schedule:read", "schedule:update"] });
	const roleId = control.data?.accessRoleId;
	const dropped = await admin.put(`~/access-roles/${roleId}`, { name: control.data?.name, kind: "COMPANY", permissions: ["schedule:update"], status: "ACTIVE" });
	await admin.delete(`~/access-roles/${roleId}`);
	lines.push(`with read → ${control.status}; update dropping read → ${dropped.status} ${dropped.errorCode ?? ""}`);
	actual(testInfo, lines.join("; "));
	expect(control.status).toBe(201);
	expect(dropped.status).toBe(400);
	expect(dropped.errorCode).toBe(PREREQUISITE_MISSING);
	expect(failures).toEqual([]);
});

/**
 * E2E-PM-004: leave headcount limits follow the coverage rule (ADR-0164). A department manager edits the limits of their
 * department only: the whole company's is shown but refused (403), another department's is hidden (404).
 */
test("E2E-PM-004 a department manager edits only the leave headcount limits their department covers", async ({}, testInfo) => {
	const seed = readSeed();
	const accounts = readAccounts();
	const signIn = async (role: Role) => (await ApiClient.signIn(accounts.emails[role], accounts.password)).withCompany(seed.companyId);
	const [admin, manager, worker] = [await signIn("admin"), await signIn("manager"), await signIn("worker")];
	const { operations, support } = seed.departments;
	const annual = rowsOf((await admin.get("~/leave-types")).data).find((type: any) => type.code === "ANNUAL");
	const limitOn = (departmentIds: string[], maxPeopleOnLeave = 5) => ({
		maxPeopleOnLeave,
		appliesToDepartmentIds: departmentIds,
		countedLeaveTypeIds: [annual.leaveTypeId],
		actionWhenLimitReached: "ALLOW_WITH_WARNING",
	});
	const create = async (departmentIds: string[], label: string): Promise<string> =>
		expectStatus(await admin.post("~/leave-headcount-limits", limitOn(departmentIds)), 201, label).leaveHeadcountLimitId;
	const companyLimit = await create([], "whole-company limit");
	const operationsLimit = await create([operations], "Operations limit");
	const supportLimit = await create([support], "Support limit");
	const role = expectStatus(
		await admin.post("~/access-roles", { name: `Leave limits ${randomUUID().slice(0, 8)}`, kind: "LOCAL", permissions: ["leave_headcount_limit:read", "leave_headcount_limit:update"] }),
		201,
		"leave limits role"
	);
	const assignment = expectStatus(
		await admin.post(`~/branches/${seed.branchId}/departments/${operations}/access-role-assignments`, { companyMembershipId: seed.membershipIds.manager, accessRoleId: role.accessRoleId }),
		201,
		"assign leave limits role"
	);
	try {
		const canEdit = new Map((await manager.get("~/leave-headcount-limits")).data.limits.map((limit: any) => [limit.leaveHeadcountLimitId, limit.canEdit]));
		const path = (limitId: string) => `~/leave-headcount-limits/${limitId}`;
		const days = `startDate=${WEEKS.published}&endDate=${addDays(WEEKS.published, 6)}`;
		const answers: Record<string, string> = {};
		const record = async (label: string, request: Promise<{ status: number; errorCode: string | undefined }>) => {
			const { status, errorCode } = await request;
			answers[label] = [status, errorCode].filter(Boolean).join(" ");
		};
		await record("edit Operations", manager.put(path(operationsLimit), limitOn([operations], 4)));
		await record("widen Operations to Support", manager.put(path(operationsLimit), limitOn([operations, support])));
		await record("edit whole company", manager.put(path(companyLimit), limitOn([], 4)));
		await record("delete whole company", manager.delete(path(companyLimit)));
		await record("edit Support", manager.put(path(supportLimit), limitOn([support], 4)));
		await record("delete Support", manager.delete(path(supportLimit)));
		await record("worker lists", worker.get("~/leave-headcount-limits"));
		await record("worker's own days over", worker.get(`~/me/leave-requests/days-over-headcount-limits?leaveType=ANNUAL&${days}`));
		const kept = new Map((await admin.get("~/leave-headcount-limits")).data.limits.map((limit: any) => [limit.leaveHeadcountLimitId, limit.maxPeopleOnLeave]));
		actual(testInfo, `canEdit: Operations ${canEdit.get(operationsLimit)}, whole company ${canEdit.get(companyLimit)}, Support ${canEdit.has(supportLimit) ? "SHOWN" : "not listed"}; ${JSON.stringify(answers)}`);
		expect(canEdit.get(operationsLimit)).toBe(true);
		expect(canEdit.get(companyLimit)).toBe(false);
		expect(canEdit.has(supportLimit)).toBe(false);
		expect(answers).toEqual({
			"edit Operations": "200",
			"widen Operations to Support": "403 LEAVE_HEADCOUNT_LIMIT_NOT_COVERED",
			"edit whole company": "403 LEAVE_HEADCOUNT_LIMIT_NOT_COVERED",
			"delete whole company": "403 LEAVE_HEADCOUNT_LIMIT_NOT_COVERED",
			"edit Support": "404 LEAVE_HEADCOUNT_LIMIT_NOT_FOUND",
			"delete Support": "404 LEAVE_HEADCOUNT_LIMIT_NOT_FOUND",
			"worker lists": expect.stringMatching(/^403/),
			"worker's own days over": "200",
		});
		expect([kept.get(companyLimit), kept.get(operationsLimit), kept.get(supportLimit)]).toEqual([5, 4, 5]);
	} finally {
		await admin.delete(`~/access-role-assignments/${assignment.accessRoleAssignmentId}`);
		await admin.delete(`~/access-roles/${role.accessRoleId}`);
		for (const limitId of [companyLimit, operationsLimit, supportLimit]) await admin.delete(`~/leave-headcount-limits/${limitId}`);
	}
});
