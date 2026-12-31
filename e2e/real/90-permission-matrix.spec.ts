import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { ApiClient, expectStatus, rowsOf } from "./support/api";
import { queryRows } from "./support/database";
import { COMPANY_A_ROLES, readAccounts, type Role, RUN_DIRECTORY } from "./support/environment";
import {
	bindingFor,
	call,
	hasUnfilledValue,
	type MatrixRow,
	meRecordExpectation,
	mismatchExpectation,
	requiredQuery,
	roleGrants,
	ROUTES_FILE,
	variantsFor,
	writeResults,
} from "./support/matrix-calls";
import { cleanFixtures, prepareFixtures } from "./support/matrix-fixtures";
import { expectedOutcome, judge, type RouteDefinition } from "./support/permission-matrix";
import { addDays, readSeed, WEEKS } from "./support/seed-data";
import { actual } from "./support/ui";

/**
 * E2E-PM: the permission matrix. Every company route in the backend (extracted from the controllers into
 * run/routes.json by tools/extract_routes.py) is called as every user type, per department variant, and judged
 * against the expected answer of its guard. An admitted write changes nothing: it stops at an empty body ({}), an empty
 * upload, or a random id for the record it would act on. A write that must be refused names the real record, since a
 * 404 for a random id would prove nothing. A route no admitted caller got a real answer from is listed as not tested.
 * Results: run/matrix-results.json and run/matrix.md.
 */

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
