import { randomUUID } from "node:crypto";

import { type ApiClient, expectStatus } from "./api";
import type { Role } from "./environment";
import { CATALOG, roleGrants } from "./matrix-calls";
import { type Grants, grantsFor, type GrantScope, mergeGrants } from "./permission-matrix";
import { departmentPath } from "./schedules";
import type { Seed } from "./seed-data";

/** Who holds the wide roles: the managers on their own department, the worker (no other role) on the North branch. */
export const WIDE_HOLDERS: Role[] = ["manager", "manager2", "worker"];

export type WideGrants = { grants: Record<Role, Grants>; roleIds: string[]; assignmentIds: string[] };

/** Every key an ordinary role can hold on such a unit; `systemRolesOnly` keys belong to the built-in roles alone. */
export function keysAllowedOn(scope: "BRANCH" | "DEPARTMENT"): string[] {
	return CATALOG.filter((entry) => entry.assignableScopes.includes(scope) && !entry.systemRolesOnly).map((entry) => entry.key);
}

export async function giveWideGrants(admin: ApiClient, seed: Seed): Promise<WideGrants> {
	const { operations, support, logistics } = seed.departments;
	const wide: WideGrants = { grants: roleGrants(seed), roleIds: [], assignmentIds: [] };
	const createRole = async (name: string, permissions: string[]): Promise<string> => {
		const role = expectStatus(await admin.post("~/access-roles", { name: `${name} ${randomUUID().slice(0, 8)}`, kind: "LOCAL", permissions }), 201, name);
		wide.roleIds.push(role.accessRoleId);
		return role.accessRoleId;
	};
	const assign = async (role: "manager" | "manager2" | "worker", accessRoleId: string, unitPath: string, keys: string[], scope: GrantScope) => {
		const body = { companyMembershipId: seed.membershipIds[role], accessRoleId };
		const assignment = expectStatus(await admin.post(`${unitPath}/access-role-assignments`, body), 201, `assign wide role to ${role}`);
		wide.assignmentIds.push(assignment.accessRoleAssignmentId);
		wide.grants[role] = mergeGrants(wide.grants[role], grantsFor(keys, scope));
	};
	const departmentKeys = keysAllowedOn("DEPARTMENT");
	const branchKeys = keysAllowedOn("BRANCH");
	const departmentRole = await createRole("Matrix department holder", departmentKeys);
	const branchRole = await createRole("Matrix branch holder", branchKeys);
	await assign("manager", departmentRole, departmentPath(seed, operations), departmentKeys, { kind: "department", departmentId: operations });
	await assign("manager2", departmentRole, departmentPath(seed, support), departmentKeys, { kind: "department", departmentId: support });
	await assign("worker", branchRole, `~/branches/${seed.northBranchId}`, branchKeys, { kind: "branch", branchId: seed.northBranchId, departmentIds: [logistics] });
	return wide;
}

export async function removeWideGrants(admin: ApiClient, wide: WideGrants): Promise<void> {
	for (const assignmentId of wide.assignmentIds) expectStatus(await admin.delete(`~/access-role-assignments/${assignmentId}`), 204, "remove wide grant");
	for (const roleId of wide.roleIds) expectStatus(await admin.delete(`~/access-roles/${roleId}`), 204, "remove wide role");
}
