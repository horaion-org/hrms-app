import type { ApiClient } from "./api";
import type { Role } from "./environment";
import type { Fixtures } from "./matrix-fixtures";
import { requiredQuery } from "./matrix-calls";
import { branchMarkersOf, branchOf, DEPARTMENT_KEYS, markersOf } from "./matrix-units";
import { bindPath, type Grants, holdsAtCompany, holdsAtDepartment, type RouteDefinition } from "./permission-matrix";
import type { DepartmentKey, Seed } from "./seed-data";
import { readWorkbookText } from "./spreadsheet";

/** One list, read by one holder, checked for one department the holder's key does not reach. */
export type ListCheck = {
	role: Role;
	route: string;
	otherDepartment: DepartmentKey;
	/** Whether the admin's answer to the same request holds rows of the other department: without any, nothing could leak. */
	otherHasRows: boolean;
	/** Whether the holder's own rows, which the admin sees, are in the holder's answer too. */
	ownRowsShown: boolean | null;
	requests: { query: string; status: number; leaked: string | null }[];
};

const RECORDS_OF_THE_COMPANY = /\{(companyId|skillId|employmentTermsId|accessRoleId)\}/g;

/** Every filtered read that names no unit and no unit's record: lists, reports, exports and holders of shared records. */
export function filteredReads(routes: RouteDefinition[]): RouteDefinition[] {
	return routes.filter(
		(route) =>
			route.method === "GET" &&
			typeof route.guard === "object" &&
			route.guard.target === "SCOPED" &&
			!route.path.replace(RECORDS_OF_THE_COMPANY, "").includes("{") &&
			!route.query.some((parameter) => parameter.required && parameter.name === "departmentId")
	);
}

/**
 * Reads each list as each holder: plainly, and filtered to the other department and its branch where the route takes
 * such a filter. A refusal is as good as an empty answer; a text of the other department in the answer is a leak.
 */
export async function checkLists(input: { seed: Seed; fixtures: Fixtures; routes: RouteDefinition[]; admin: ApiClient; holders: { role: Role; client: ApiClient; grants: Grants }[] }): Promise<ListCheck[]> {
	const { seed, fixtures, admin } = input;
	const checks: ListCheck[] = [];
	const cache = new Map<string, string>();
	const adminText = async (url: string) => {
		if (!cache.has(url)) cache.set(url, (await readText(admin, url)).text);
		return cache.get(url)!;
	};
	const markers = Object.fromEntries(DEPARTMENT_KEYS.map((department) => [department, unitMarkers(seed, fixtures, department)])) as Record<DepartmentKey, string[]>;
	for (const { role, client, grants } of input.holders) {
		for (const route of filteredReads(input.routes)) {
			const key = (route.guard as { key: string }).key;
			if (holdsAtCompany(grants, key)) continue;
			const own = DEPARTMENT_KEYS.filter((department) => holdsAtDepartment(grants, key, seed.departments[department]));
			if (own.length === 0) continue;
			const ownUrl = urlOf(route, own[0]!, seed, fixtures);
			const ownRowsShown = containsAny(await adminText(ownUrl), markers[own[0]!]) ? containsAny((await readText(client, ownUrl)).text, markers[own[0]!]) : null;
			for (const other of DEPARTMENT_KEYS.filter((department) => !own.includes(department))) {
				const plain = urlOf(route, other, seed, fixtures);
				const separator = plain.includes("?") ? "&" : "?";
				const takes = (name: string) => route.query.some((parameter) => parameter.name === name && !parameter.required);
				const urls = [
					plain,
					...(takes("departmentId") ? [`${plain}${separator}departmentId=${seed.departments[other]}`] : []),
					...(takes("branchId") ? [`${plain}${separator}branchId=${branchOf(seed, other)}`] : []),
				];
				// An id the request itself names proves nothing.
				const foreign = foreignMarkers(seed, fixtures, own, other, role);
				const requests = [];
				for (const url of urls) {
					const { status, text } = await readText(client, url);
					const leaked = status < 300 ? (foreign.find((marker) => !url.includes(marker) && text.includes(marker)) ?? null) : null;
					requests.push({ query: url.split("?")[1] ?? "", status, leaked });
				}
				const otherHasRows = containsAny(await adminText(plain), foreign.filter((marker) => !plain.includes(marker)));
				checks.push({ role, route: route.path.replace("/api/v1/companies/{companyId}", "~"), otherDepartment: other, otherHasRows, ownRowsShown, requests });
			}
		}
	}
	return checks;
}

/**
 * What an answer to a holder of `own` may never contain about `other`: its records and people, its branch when the holder
 * has no department there, and the admin's import, which only its author and company-wide holders read. The holder's own
 * name and id are theirs to read wherever they work.
 */
export function foreignMarkers(seed: Seed, fixtures: Fixtures, own: DepartmentKey[], other: DepartmentKey, role: Role): string[] {
	const self = seed.members.find((member) => member.role === role);
	const sharesBranch = own.some((department) => branchOf(seed, department) === branchOf(seed, other));
	return [...unitMarkers(seed, fixtures, other), ...(sharesBranch ? [] : branchMarkersOf(seed, other)), fixtures.single["importId"]!].filter((marker) => marker !== self?.membershipId && marker !== self?.name);
}

/** The seed's markers plus the ids the matrix made for the department. */
function unitMarkers(seed: Seed, fixtures: Fixtures, department: DepartmentKey): string[] {
	const made = Object.entries(fixtures.perDepartment)
		.filter(([name]) => name !== "branchMembershipId")
		.map(([, ids]) => ids[department]);
	return [...new Set([...markersOf(seed, department), ...made])];
}

function urlOf(route: RouteDefinition, department: DepartmentKey, seed: Seed, fixtures: Fixtures): string {
	const values: Record<string, string> = { ...fixtures.single, companyId: seed.companyId };
	for (const [name, ids] of Object.entries(fixtures.perDepartment)) values[name] = ids[department];
	const query = requiredQuery(route, values);
	const page = pageOf(route);
	return bindPath(route.path, values) + (query ? query + page.replace("?", "&") : page);
}

/** Paged lists answer 20 rows unless asked for more; the other reads ignore the size. */
function pageOf(route: RouteDefinition): string {
	return /\/(export|template)$/.test(route.path) ? "" : "?page=0&size=100";
}

function containsAny(text: string, markers: string[]): boolean {
	return markers.some((marker) => text.includes(marker));
}

/** The answer as text; a workbook is unpacked, since its bytes would hide every name in it. */
async function readText(client: ApiClient, url: string): Promise<{ status: number; text: string }> {
	const { status, bytes } = await client.download(url);
	const isWorkbook = bytes.subarray(0, 2).toString() === "PK";
	return { status, text: isWorkbook ? readWorkbookText(bytes) : bytes.toString("utf8") };
}
