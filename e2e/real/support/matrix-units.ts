import type { DepartmentKey, Seed } from "./seed-data";

/** The seed's three departments: Operations and Support share the Central branch, Logistics is in North. */
export const DEPARTMENT_KEYS: DepartmentKey[] = ["operations", "support", "logistics"];

export function branchOf(seed: Seed, department: DepartmentKey): string {
	return department === "logistics" ? seed.northBranchId : seed.branchId;
}

/** The other branch's id and name, for a holder who has no department in it. */
export function branchMarkersOf(seed: Seed, department: DepartmentKey): string[] {
	return department === "logistics" ? [seed.northBranchId, '"North"'] : [seed.branchId, '"Central"'];
}

/** Texts that only an answer about this department holds: its ids and the names of its people, jobs and shifts. */
export function markersOf(seed: Seed, department: DepartmentKey): string[] {
	const byDepartment = {
		operations: { jobTitles: [seed.jobTitles.officer, seed.jobTitles.supervisor], shifts: [seed.shifts.morning, seed.shifts.evening, seed.shifts.night], names: ['"Operations"', "Security Officer"] },
		support: { jobTitles: [seed.jobTitles.agent], shifts: [seed.shifts.day], names: ['"Support"', "Support Agent"] },
		logistics: { jobTitles: [seed.jobTitles.driver], shifts: [seed.shifts.delivery], names: ['"Logistics"', "Delivery Driver"] },
	}[department];
	const people = seed.members.filter((member) => member.department === department);
	return [seed.departments[department], ...byDepartment.jobTitles, ...byDepartment.shifts, ...byDepartment.names, ...people.flatMap((person) => [person.membershipId, person.name])];
}
