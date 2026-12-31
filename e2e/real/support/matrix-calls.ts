import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

import { ApiClient } from "./api";
import { COMPANY_A_ROLES, type Role, RUN_DIRECTORY } from "./environment";
import type { Fixtures } from "./matrix-fixtures";
import { bindPath, type CallTarget, type Expectation, type Grants, grantsFor, type RouteDefinition, type Verdict } from "./permission-matrix";
import { ROLE_KEYS } from "./roles";
import { addDays, readSeed, type Seed, WEEKS } from "./seed-data";

export const ROUTES_FILE = process.env["E2E_ROUTES_FILE"] ?? `${RUN_DIRECTORY}/run/routes.json`;
const CATALOG_KEYS: string[] = (
	JSON.parse(
		readFileSync(process.env["E2E_CATALOG_FILE"] ?? `${RUN_DIRECTORY}/run/permission-catalog.json`, "utf8")
	) as { permissions: { key: string }[] }
).permissions.map((entry) => entry.key);

export type Variant = "operations" | "support" | "mismatch" | "company-b";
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
export function mismatchExpectation(route: RouteDefinition): Expectation {
	if (typeof route.guard !== "object") return "EITHER";
	return "HIDE";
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

export function needsDepartmentInQuery(route: RouteDefinition): boolean {
	return route.query.some((parameter) => parameter.required && parameter.name === "departmentId");
}

/** The route's required query, filled from the path's ids and the defaults. */
export function requiredQuery(route: RouteDefinition, values: Record<string, string>): string {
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
export function hasUnfilledValue(url: string): boolean {
	return url.includes("{") || url.includes("undefined");
}

/**
 * Ids for one call. `realRecordUrl` names the record itself, for reads and for callers who must be refused. `url` is
 * the same for a read; for a write it names a random record, so nothing changes when admitted. Where the matrix made
 * no such record (`recordExists` false) both name the random one.
 */
type Binding = { url: string; realRecordUrl: string; recordExists: boolean; target: CallTarget; foreignIds: boolean; department: "operations" | "support" };

export function bindingFor(route: RouteDefinition, variant: Variant, seed: Seed, fixtures: Fixtures): Binding | null {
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
export function meRecordExpectation(route: RouteDefinition, role: Role, department: "operations" | "support"): Expectation | null {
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
export async function call(client: ApiClient, route: RouteDefinition, url: string): Promise<{ status: number; leak?: string }> {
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
export function writeResults(rows: MatrixRow[], unaudited: MatrixRow[], routes: RouteDefinition[]): void {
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
