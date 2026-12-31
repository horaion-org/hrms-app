import type { SelectOption } from "@/components/forms/Select";
import type { JobTitleOption } from "@/features/leaveHeadcountLimits/api";
import type { DepartmentChoice } from "@/features/workspace/unitChoices";

/**
 * The job titles a dialog offers: those the API lists for the person, and
 * the edited limit's own, so one switched off since is kept. By Department,
 * then name.
 */
export const offeredJobTitles = (
	listed: ReadonlyArray<JobTitleOption>,
	own: ReadonlyArray<JobTitleOption> = []
): Array<JobTitleOption> =>
	[
		...new Map(
			[...listed, ...own].map((title) => [title.jobTitleId, title])
		).values(),
	].sort(
		(first, second) =>
			first.departmentName.localeCompare(second.departmentName) ||
			first.departmentId.localeCompare(second.departmentId) ||
			first.jobTitleName.localeCompare(second.jobTitleName)
	);

/**
 * The select's options, each Department heading its own. Two Departments of
 * the same name are told apart by their Branch: "Kitchen · Orchard".
 */
export const jobTitleOptions = (
	titles: ReadonlyArray<JobTitleOption>,
	departments: ReadonlyArray<DepartmentChoice>
): Array<SelectOption> => {
	const headingOf = ({
		departmentId,
		departmentName,
	}: JobTitleOption): string => {
		const nameIsShared = titles.some(
			(other) =>
				other.departmentName === departmentName &&
				other.departmentId !== departmentId
		);
		const branchName = departments.find(
			(department) => department.departmentId === departmentId
		)?.branchName;
		return nameIsShared && branchName
			? `${departmentName} · ${branchName}`
			: departmentName;
	};
	return titles.map((title) => ({
		value: title.jobTitleId,
		label: title.jobTitleName,
		group: headingOf(title),
	}));
};
