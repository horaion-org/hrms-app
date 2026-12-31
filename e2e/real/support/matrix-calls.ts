import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

import { ApiClient } from "./api";
import { queryRows } from "./database";
import { type Role, RUN_DIRECTORY } from "./environment";
import type { Fixtures } from "./matrix-fixtures";
import { branchOf } from "./matrix-units";
import { bindPath, type CallTarget, expectedOutcome, type Expectation, type Grants, grantsFor, judge, type RouteDefinition, type Verdict } from "./permission-matrix";
import { ROLE_KEYS } from "./roles";
import { addDays, type DepartmentKey, readSeed, type Seed, WEEKS } from "./seed-data";
import { validBody } from "./valid-bodies";

export const ROUTES_FILE = process.env["E2E_ROUTES_FILE"] ?? `${RUN_DIRECTORY}/run/routes.json`;
type CatalogEntry = { key: string; assignableScopes: ("COMPANY" | "BRANCH" | "DEPARTMENT")[]; systemRolesOnly: boolean };
export const CATALOG = (
	JSON.parse(readFileSync(process.env["E2E_CATALOG_FILE"] ?? `${RUN_DIRECTORY}/run/permission-catalog.json`, "utf8")) as { permissions: CatalogEntry[] }
).permissions;
const CATALOG_KEYS = CATALOG.map((entry) => entry.key);

/**
 * Where a call is sent. The first three name a department and its own record; the rest name a record or a department
 * through a path it does not belong to, so nobody may be let in, whatever they hold.
 */
export type Variant = DepartmentKey | "mismatch" | "mismatch-operations" | "mismatch-logistics" | "wrong-branch" | "company-b";
type Place = { branch: DepartmentKey; department: DepartmentKey; record: DepartmentKey };
const PLACES: Record<Variant, Place> = {
	operations: { branch: "operations", department: "operations", record: "operations" },
	support: { branch: "support", department: "support", record: "support" },
	logistics: { branch: "logistics", department: "logistics", record: "logistics" },
	mismatch: { branch: "support", department: "support", record: "operations" },
	"mismatch-operations": { branch: "operations", department: "operations", record: "logistics" },
	"mismatch-logistics": { branch: "logistics", department: "logistics", record: "operations" },
	"wrong-branch": { branch: "logistics", department: "operations", record: "operations" },
	"company-b": { branch: "operations", department: "operations", record: "operations" },
};
const MISPLACED: Variant[] = ["mismatch", "mismatch-operations", "mismatch-logistics", "wrong-branch"];

/** Path ids of records that belong to one department. */
const DEPARTMENT_RECORDS = [
	"membershipId", "memberId", "departmentMembershipId", "leaveRequestId", "scheduleId", "noteId", "entryId", "jobTitleId", "shiftId", "constraintId",
	"accessRoleAssignmentId", "leaveDurationId", "leaveHeadcountLimitId", "instanceId", "offerId", "changeId",
];
/** A company-wide holder reads every import, anyone else only the ones they started (MemberImportJobStore). */
const COMPANY_WIDE_RECORDS = ["importId"];

export type MatrixRow = {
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

/** The grants each user type holds in company A, mirroring the seed's role assignments. */
export function roleGrants(seed: Seed): Record<Role, Grants> {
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
export function variantsFor(route: RouteDefinition): Variant[] {
	const variants: Variant[] = ["operations"];
	if (isDepartmentBound(route)) variants.push("support");
	if (route.path.includes("{departmentId}/") && namesOneOf(route, DEPARTMENT_RECORDS)) variants.push("mismatch");
	if (route.method === "GET") variants.push("company-b");
	return variants;
}

/** For the wide grants: every unit in turn, every holder's own path with another unit's record, and a wrong branch. */
export function unitVariantsFor(route: RouteDefinition): Variant[] {
	const variants: Variant[] = ["operations"];
	if (isDepartmentBound(route)) variants.push("support");
	if (isDepartmentBound(route) || route.path.includes("{branchId}")) variants.push("logistics");
	if (route.path.includes("{departmentId}/") && namesOneOf(route, DEPARTMENT_RECORDS)) variants.push("mismatch", "mismatch-operations", "mismatch-logistics");
	if (route.path.includes("{branchMembershipId}")) variants.push("mismatch-logistics");
	if (route.path.includes("{departmentId}")) variants.push("wrong-branch");
	return variants;
}

function namesOneOf(route: RouteDefinition, params: string[]): boolean {
	return params.some((param) => route.path.includes(`{${param}}`));
}

function isDepartmentBound(route: RouteDefinition): boolean {
	return needsDepartmentInQuery(route) || namesOneOf(route, ["departmentId", ...DEPARTMENT_RECORDS]);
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

/** The people events are who joins, leaves or ends probation: everyone imported by the seed joined on 2026-01-05. */
const JOINING_DAYS = ["2026-01-01", "2026-01-14"];

export function needsDepartmentInQuery(route: RouteDefinition): boolean {
	return route.query.some((parameter) => parameter.required && parameter.name === "departmentId");
}

/** The route's required query, filled from the path's ids and the defaults. */
export function requiredQuery(route: RouteDefinition, values: Record<string, string>): string {
	const month = WEEKS.published.slice(0, 7);
	const week = [WEEKS.published, addDays(WEEKS.published, 6)];
	const [from, to] = MONTH_RANGE.test(route.path) ? [month, month] : route.path.endsWith("/member-profiles/events") ? JOINING_DAYS : week;
	const queryValues: Record<string, string | undefined> = {
		...QUERY_DEFAULTS,
		from,
		to,
		subjectId: values["approvalScheduleId"],
		companyMembershipId: values["membershipId"],
		departmentId: values["departmentId"],
		weekStartMonday: route.path.endsWith("/shift-preferences") ? values["preferenceWeek"] : WEEKS.published,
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
export type Binding = { url: string; realRecordUrl: string; recordExists: boolean; target: CallTarget; foreignIds: boolean; department: DepartmentKey; values: Record<string, string> };

function bindingFor(route: RouteDefinition, variant: Variant, seed: Seed, fixtures: Fixtures): Binding | null {
	if (route.method === "DELETE" && route.body === "json") return null;
	const place = PLACES[variant];
	const department = place.record;
	const values: Record<string, string> = {
		companyId: variant === "company-b" ? seed.companyB.companyId : seed.companyId,
		branchId: branchOf(seed, place.branch),
		departmentId: seed.departments[place.department],
		...fixtures.single,
	};
	for (const [name, perDepartment] of Object.entries(fixtures.perDepartment)) values[name] = perDepartment[department];
	if (route.path.includes("scheduling-policy/constraints/{constraintId}")) values["constraintId"] = fixtures.single["policyConstraintId"] ?? "";
	if (route.path.includes("/deleted-schedules/")) values["scheduleId"] = values["deletedScheduleId"] ?? "";
	if (route.path.includes("/me/leave-requests/")) values["leaveRequestId"] = fixtures.single["workerLeaveRequestId"] ?? "";
	values["companyMembershipId"] = values["membershipId"] ?? "";
	values["subjectId"] = values["approvalScheduleId"] ?? "";

	const realValues = { ...values };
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
	const target: CallTarget = {
		// A department named in a required query (`?departmentId=`) is the guard's target as one in the path is.
		pathDepartmentId: route.path.includes("{departmentId}") || needsDepartmentInQuery(route) ? (values["departmentId"] ?? null) : null,
		pathBranchId: route.path.includes("{branchId}") && !route.path.includes("{departmentId}") ? (values["branchId"] ?? null) : null,
		recordDepartmentId: namesOneOf(route, DEPARTMENT_RECORDS) ? seed.departments[department] : null,
		recordIsCompanyWide: namesOneOf(route, COMPANY_WIDE_RECORDS),
	};
	// The member import's id names no organisation import, and no signed-in user type is a part-timer with a week set.
	const isNeverMade = /\/(organisation-imports\/\{importId\}|me\/availability\/weeks\/)/.test(route.path) || params.some((param) => fixtures.neverMade.has(param));
	const recordExists = hasRealRecord && !isNeverMade;
	const foreignIds = variant === "company-b" && (params.length > 1 || needsDepartmentInQuery(route));
	return { url, realRecordUrl: hasRealRecord ? realRecordUrl : url, recordExists, target, foreignIds, department, values: realValues };
}

/**
 * /me routes that name a record: only its owner may read it. The leave request is the worker's, the notification and
 * the roster submitted for approval the admin's, and a published roster lists its own department's staff only.
 */
function meRecordExpectation(route: RouteDefinition, role: Role, department: DepartmentKey): Expectation | null {
	if (!route.path.includes("/me/") || !/\{(leaveRequestId|notificationId|scheduleId|instanceId|offerId)\}/.test(route.path)) return null;
	if (route.path.includes("{notificationId}") || route.path.includes("{instanceId}")) return role === "admin" ? "PASS" : "HIDE";
	if (route.path.includes("{scheduleId}")) {
		const staff: Record<DepartmentKey, Role[]> = { operations: ["manager", "editor", "approver", "worker"], support: ["manager2", "hr"], logistics: [] };
		return staff[department].includes(role) ? "PASS" : "HIDE";
	}
	if (route.path.includes("{leaveRequestId}")) return role === "worker" ? "PASS" : "HIDE";
	return "HIDE";
}

const COMPANY_B_MARKERS = (seed: Seed) => [seed.companyB.companyId, seed.companyB.branchId, seed.companyB.departmentId, seed.companyB.memberMembershipId, "E2E Other Co", "Bo Patroller", "Harbour"];
const COMPANY_A_MARKERS = (seed: Seed) => [seed.companyId, seed.branchId, seed.departments.operations, seed.departments.support, "E2E Security Co", "Wan Worker", "Operations"];

/** Sends one call and scans a successful body for the other company's identifiers and for `foreignMarkers`. */
async function call(client: ApiClient, route: RouteDefinition, url: string, body: unknown = {}, foreignMarkers: string[] = []): Promise<{ status: number; leak?: string }> {
	const seed = readSeed();
	const scoped = new ApiClient((client as any).accessToken, undefined);
	let result;
	if (route.method === "GET") result = await scoped.get(url);
	else if (route.body === "multipart") result = await scoped.upload(url, new FormData());
	else if (route.body === "json") result = await (scoped as any)[route.method.toLowerCase()](url, body);
	else result = await (scoped as any)[route.method.toLowerCase()](url);
	if (result.status >= 200 && result.status < 300) {
		const isCompanyB = url.includes(seed.companyB.companyId);
		const markers = [...(isCompanyB ? COMPANY_A_MARKERS(seed) : COMPANY_B_MARKERS(seed)), ...foreignMarkers];
		const leak = markers.find((marker) => result.text.includes(marker));
		return { status: result.status, leak };
	}
	return { status: result.status };
}

/** One pass over the routes: who calls, with which grants, in which variants. */
export type MatrixRun = {
	seed: Seed;
	fixtures: Fixtures;
	clients: Partial<Record<Role, ApiClient>>;
	grants: Record<Role, Grants>;
	variants: (route: RouteDefinition) => Variant[];
	callers: (variant: Variant) => Role[];
	/** Texts a caller may never read in an answer, beyond the other company's. */
	foreignMarkers?: (role: Role) => string[];
};

export async function callEveryRoute(run: MatrixRun, routes: RouteDefinition[]): Promise<MatrixRow[]> {
	const rows: MatrixRow[] = [];
	for (const route of routes) {
		for (const variant of run.variants(route)) {
			const binding = bindingFor(route, variant, run.seed, run.fixtures);
			if (!binding || hasUnfilledValue(binding.url)) continue;
			for (const role of run.callers(variant)) rows.push(await callOnce(run, route, variant, binding, role));
		}
	}
	return rows;
}

async function callOnce(run: MatrixRun, route: RouteDefinition, variant: Variant, binding: Binding, role: Role): Promise<MatrixRow> {
	const client = run.clients[role]!;
	const expected = expectationFor(run, route, variant, binding, role);
	const mustBeRefused = expected === "REFUSE" || expected === "HIDE";
	const url = mustBeRefused ? binding.realRecordUrl : binding.url;
	const recordExists = binding.recordExists && (mustBeRefused || url === binding.realRecordUrl);
	const heldElsewhere = typeof route.guard === "object" && (run.grants[role][route.guard.key] ?? []).length > 0;
	const markers = run.foreignMarkers?.(role) ?? [];
	let answer = await call(client, route, url, {}, markers);
	let verdict = judge(expected, answer.status, route.method, heldElsewhere, recordExists);
	let note = answer.leak ? `body names ${answer.leak}` : undefined;
	const body = verdict === "INCONCLUSIVE" && route.body === "json" ? validBody(route, binding.values, run.seed) : undefined;
	if (body) {
		answer = await call(client, route, url, body, markers);
		verdict = judge(expected, answer.status, route.method, heldElsewhere, recordExists);
		note = "an empty body was refused by validation; this is the answer to a valid one";
	}
	return {
		route: route.path.replace("/api/v1/companies/{companyId}", "~"),
		method: route.method,
		key: typeof route.guard === "object" ? route.guard.key : String(route.guard),
		mode: typeof route.guard === "object" ? route.guard.target : String(route.guard),
		variant,
		role,
		url,
		expected,
		status: answer.status,
		verdict: answer.leak ? "LEAK" : verdict,
		note,
	};
}

function expectationFor(run: MatrixRun, route: RouteDefinition, variant: Variant, binding: Binding, role: Role): Expectation {
	if (variant === "company-b") return role !== "ownerB" ? "REFUSE" : binding.foreignIds ? "HIDE" : "PASS";
	if (role === "ownerB") return "REFUSE";
	if (MISPLACED.includes(variant)) return typeof route.guard === "object" ? "HIDE" : "EITHER";
	return meRecordExpectation(route, role, binding.department) ?? expectedOutcome(route, run.grants[role], true, binding.target);
}

/** The 403s that left no DENIED audit row naming the caller, the endpoint and the method. */
export function withoutDeniedAudit(rows: MatrixRow[], clients: Partial<Record<Role, ApiClient>>, startedAt: string): MatrixRow[] {
	const denied = queryRows(`SELECT actor_sub, detail FROM audit_events WHERE outcome = 'DENIED' AND occurred_at >= '${startedAt}'`);
	// The audit trail caps each detail value at 255 characters (AuditDetailValues), so long endpoints match by prefix.
	const entries = denied.map((row) => {
		const detail = JSON.parse(row["detail"] || "{}") as { http_method?: string; endpoint?: string };
		return { actor: row["actor_sub"], method: detail.http_method, endpoint: detail.endpoint ?? "" };
	});
	return rows.filter(
		(row) =>
			row.status === 403 &&
			!entries.some((entry) => entry.actor === clients[row.role]?.subject() && entry.method === row.method && (row.url.split("?")[0] ?? "").startsWith(entry.endpoint) && entry.endpoint.length > 0)
	);
}

/** Verdicts that fail the pass. */
export function failuresOf(rows: MatrixRow[]): string[] {
	return rows
		.filter((row) => !["OK", "INCONCLUSIVE", "NOT_TESTED"].includes(row.verdict))
		.map((row) => `${row.verdict} ${row.role} ${row.method} ${row.route} [${row.variant}] expected ${row.expected} got ${row.status}${row.note ? ` (${row.note})` : ""}`);
}

/** Writes one pass as JSON (`run/<name>-results.json`) and as a route × role table (`run/<name>.md`). */
export function writeResults(name: string, rows: MatrixRow[], unaudited: MatrixRow[], routes: RouteDefinition[]): void {
	const roles = [...new Set(rows.map((row) => row.role))];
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
	writeFileSync(`${RUN_DIRECTORY}/run/${name}-results.json`, JSON.stringify({ rows, unaudited, notTested }, null, 1));
	writeFileSync(`${RUN_DIRECTORY}/run/${name}.md`, [...summary, "", ...lines].join("\n"));
}

/** Whether the row proves the route lets someone in: a read that answered, or a write that got past the guard. */
function showsAdmission(row: MatrixRow): boolean {
	return row.expected === "PASS" && row.verdict === "OK" && (row.method !== "GET" || row.status < 300);
}

function short(expected: Expectation): string {
	return { PASS: "P", REFUSE: "R", HIDE: "H", EITHER: "E" }[expected];
}
