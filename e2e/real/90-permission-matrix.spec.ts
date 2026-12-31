import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { ApiClient, expectStatus, rowsOf } from "./support/api";
import { COMPANY_A_ROLES, readAccounts, type Role, RUN_DIRECTORY } from "./support/environment";
import { checkOtherUnitInBody } from "./support/matrix-bodies";
import { callEveryRoute, failuresOf, type MatrixRow, roleGrants, ROUTES_FILE, unitVariantsFor, variantsFor, withoutDeniedAudit, writeResults } from "./support/matrix-calls";
import { cleanFixtures, type Fixtures, prepareFixtures } from "./support/matrix-fixtures";
import { giveWideGrants, removeWideGrants, WIDE_HOLDERS, type WideGrants } from "./support/matrix-grants";
import { checkLists, foreignMarkers, type ListCheck } from "./support/matrix-lists";
import { DEPARTMENT_KEYS } from "./support/matrix-units";
import { type Grants, holdsAtDepartment, judge, type RouteDefinition } from "./support/permission-matrix";
import { addDays, readSeed, type Seed, WEEKS } from "./support/seed-data";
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

const readRoutes = () => JSON.parse(readFileSync(ROUTES_FILE, "utf8")) as RouteDefinition[];
const signIn = async (role: Role) => {
	const accounts = readAccounts();
	return (await ApiClient.signIn(accounts.emails[role], accounts.password)).withCompany(readSeed().companyId);
};

let fixtures: Fixtures;

test.beforeAll(async () => {
	test.setTimeout(900_000);
	fixtures = await prepareFixtures(await signIn("admin"), readSeed());
});

test.afterAll(async () => {
	if (fixtures) await cleanFixtures(await signIn("admin"), fixtures);
});

test("E2E-PM-001 every route × every user type answers as its guard says", async () => {
	const seed = readSeed();
	const routes = readRoutes();
	const clients = {} as Record<Role, ApiClient>;
	for (const role of [...COMPANY_A_ROLES, "ownerB" as Role]) clients[role] = await signIn(role);
	const startedAt = new Date().toISOString();
	const rows: MatrixRow[] = await callEveryRoute(
		{
			seed,
			fixtures,
			clients,
			grants: roleGrants(seed),
			variants: variantsFor,
			// Company B's owner also calls company A's own routes (every method): a non-member must be refused.
			callers: (variant) => (variant === "company-b" ? ["ownerB", "admin"] : variant === "operations" ? [...COMPANY_A_ROLES, "ownerB"] : COMPANY_A_ROLES),
		},
		routes.filter((route) => route.path.includes("{companyId}"))
	);

	// Routes outside a company (/api/v1/me...): every signed-in user type is admitted.
	for (const route of routes.filter((candidate) => candidate.path.startsWith("/api/v1/me") && candidate.method === "GET")) {
		for (const role of COMPANY_A_ROLES) {
			const { status } = await clients[role].get(route.path);
			rows.push({ route: route.path, method: route.method, key: String(route.guard), mode: "SIGNED_IN", variant: "operations", role, url: route.path, expected: "PASS", status, verdict: judge("PASS", status, "GET", false, true) });
		}
	}

	const unaudited = withoutDeniedAudit(rows, clients, startedAt);
	writeResults("matrix", rows, unaudited, routes);
	expect.soft(unaudited.map((row) => `${row.role} ${row.method} ${row.url}`), "403s without a DENIED audit row").toEqual([]);
	expect(failuresOf(rows)).toEqual([]);
});

/**
 * E2E-PM-002: lists are filtered to the caller's scope. Every list, report and export is read as each holder of its key
 * below the company, also filtered to a department the key does not reach; nothing of that department may be in the
 * answer. A list in which that department has no rows, so nothing could leak, is recorded as not tested.
 */
test("E2E-PM-002 lists only return the caller's departments", async ({}, testInfo) => {
	const grants = roleGrants(readSeed());
	const checks = await readListsAs(["manager", "manager2", "editor", "approver"], grants);
	reportLists("list-scope", checks, testInfo);
});

async function readListsAs(roles: Role[], grants: Record<Role, Grants>): Promise<ListCheck[]> {
	const holders = await Promise.all(roles.map(async (role) => ({ role, client: await signIn(role), grants: grants[role] })));
	return checkLists({ seed: readSeed(), fixtures, routes: readRoutes(), admin: await signIn("admin"), holders });
}

function reportLists(name: string, checks: ListCheck[], testInfo: Parameters<typeof actual>[0]): void {
	writeFileSync(`${RUN_DIRECTORY}/run/${name}.json`, JSON.stringify(checks, null, 1));
	const lineOf = (check: ListCheck) => `${check.role} GET ${check.route} (${check.otherDepartment})`;
	const tested = checks.filter((check) => check.otherHasRows);
	actual(testInfo, `${tested.length} of ${checks.length} list reads had rows of another department to leak; without any: ${checks.filter((check) => !check.otherHasRows).map(lineOf).join("; ") || "none"}`);
	const leaks = checks.flatMap((check) => check.requests.filter((request) => request.leaked).map((request) => `${lineOf(check)} ?${request.query} names ${request.leaked}`));
	const errors = checks.flatMap((check) => check.requests.filter((request) => request.status >= 400 && ![403, 404].includes(request.status)).map((request) => `${lineOf(check)} ?${request.query} answered ${request.status}`));
	expect.soft(leaks, "rows of a department the caller's key does not reach").toEqual([]);
	expect.soft(errors, "lists that answered neither rows nor a refusal").toEqual([]);
	expect(checks.filter((check) => check.ownRowsShown === false).map(lineOf), "lists that hide the caller's own rows").toEqual([]);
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

/**
 * E2E-PM-005 and its lists: the same routes with wide grants. Operations' and Support's managers hold every key the
 * catalogue allows on a department, on their own only; the worker, who holds no role otherwise, holds every key it
 * allows on a branch, on North only. Each must stay inside: other units' real records, their own path with another
 * unit's record, a department under the wrong branch, and another unit's ids in a request body are all refused.
 */
test.describe("wide grants", () => {
	let wide: WideGrants;

	test.beforeAll(async () => {
		wide = await giveWideGrants(await signIn("admin"), readSeed());
	});

	test.afterAll(async () => {
		if (wide) await removeWideGrants(await signIn("admin"), wide);
	});

	test("E2E-PM-005 department and branch holders of every key stay inside their unit", async () => {
		const seed = readSeed();
		const routes = readRoutes().filter((route) => route.path.includes("{companyId}") && typeof route.guard === "object");
		const callers: Role[] = ["admin", ...WIDE_HOLDERS];
		const clients = Object.fromEntries(await Promise.all(callers.map(async (role) => [role, await signIn(role)]))) as Record<Role, ApiClient>;
		const startedAt = new Date().toISOString();
		const rows = await callEveryRoute({ seed, fixtures, clients, grants: wide.grants, variants: unitVariantsFor, callers: () => callers, foreignMarkers: (role) => markersOutside(role, seed, wide.grants[role]) }, routes);
		const unaudited = withoutDeniedAudit(rows, clients, startedAt);
		writeResults("matrix-wide", rows, unaudited, routes);
		expect.soft(unaudited.map((row) => `${row.role} ${row.method} ${row.url}`), "403s without a DENIED audit row").toEqual([]);
		expect(failuresOf(rows)).toEqual([]);
	});

	test("E2E-PM-005 another unit's ids in a request body are refused", async ({}, testInfo) => {
		const checks = await checkOtherUnitInBody({ seed: readSeed(), fixtures, admin: await signIn("admin"), clients: { manager: await signIn("manager"), manager2: await signIn("manager2"), worker: await signIn("worker") } });
		writeFileSync(`${RUN_DIRECTORY}/run/matrix-wide-bodies.json`, JSON.stringify(checks, null, 1));
		actual(testInfo, checks.map((check) => `${check.role} ${check.label} → ${check.status} ${check.code}`).join("; "));
		expect(checks.filter((check) => check.reachedOtherUnit).map((check) => `${check.role} ${check.label} → ${check.status}`)).toEqual([]);
	});

	test("E2E-PM-002 with wide grants, lists only return the caller's own unit", async ({}, testInfo) => {
		// A role names no unit, so its answer has no rows to leak, but its holder count must leave the others out: the
		// matrix gave its approver role to one member of each department.
		const role = `~/access-roles/${fixtures.single["accessRoleId"]}`;
		const holderCounts: Record<string, number> = {};
		for (const holder of ["admin" as Role, ...WIDE_HOLDERS]) holderCounts[holder] = (await (await signIn(holder)).get(role)).data.holderCount;
		testInfo.annotations.push({ type: "actual", description: `holders of one role as each caller sees them: ${JSON.stringify(holderCounts)}` });
		expect.soft(holderCounts).toEqual({ admin: 3, manager: 1, manager2: 1, worker: 1 });
		reportLists("list-scope-wide", await readListsAs(WIDE_HOLDERS, wide.grants), testInfo);
	});
});

/** What a wide holder may never read in any answer: whatever belongs to a department their grants do not reach. */
function markersOutside(role: Role, seed: Seed, grants: Grants): string[] {
	if (role === "admin") return [];
	const own = DEPARTMENT_KEYS.filter((department) => holdsAtDepartment(grants, "department:read", seed.departments[department]));
	return DEPARTMENT_KEYS.filter((department) => !own.includes(department)).flatMap((department) => foreignMarkers(seed, fixtures, own, department, role));
}
