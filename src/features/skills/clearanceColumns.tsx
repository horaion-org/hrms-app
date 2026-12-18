import type { TFunction } from "i18next";
import type { ReactNode } from "react";
import { formatDate } from "@/components/forms/Calendar";
import { Badge } from "@/components/ui/Badge";
import type { DataTableColumn } from "@/components/ui/DataTable";
import { PersonCell } from "@/features/people/PersonCell";
import type { ClearanceEntry, ClearanceProblem } from "@/features/skills/api";
import { clearanceProblemLabelKey } from "@/features/skills/clearanceWords";

const key = "organisation.skills.clearance";

/** One reason as an error Badge: its label, with the skill it is about when it names one. */
const problemBadge = (problem: ClearanceProblem, t: TFunction): ReactNode => {
	const label = t(clearanceProblemLabelKey(problem.kind));
	return (
		<Badge tone="error">
			{problem.skillName
				? t(`${key}.problemOf`, { problem: label, skill: problem.skillName })
				: label}
		</Badge>
	);
};

/** The job title and the grade held today, "Security Officer · SSO"; "—" for each part not known. */
const roleLabel = (entry: ClearanceEntry, t: TFunction): string =>
	t(`${key}.role`, {
		jobTitle: entry.jobTitleName ?? t(`${key}.none`),
		grade: entry.heldGradeCode ?? t(`${key}.none`),
	});

/**
 * The clearance list's columns: the person, their job title and grade, why
 * they are not cleared today, and the required credentials that expire
 * within the window. Phones keep the person and today's reasons.
 */
export const clearanceColumns = (
	t: TFunction,
	locale: string
): Array<DataTableColumn<ClearanceEntry>> => [
	{
		id: "person",
		header: t(`${key}.person`),
		cell: (entry) => (
			<PersonCell membershipId={entry.membershipId} name={entry.displayName} />
		),
	},
	{
		id: "role",
		header: t(`${key}.jobTitleAndGrade`),
		cell: (entry) => roleLabel(entry, t),
		hideBelow: "md",
	},
	{
		id: "today",
		header: t(`${key}.today`),
		cell: (entry) =>
			entry.problemsToday.length === 0 ? (
				t(`${key}.none`)
			) : (
				<span className="flex flex-wrap gap-2">
					{entry.problemsToday.map((problem) => (
						<span key={`${problem.kind}-${problem.skillId ?? ""}`}>
							{problemBadge(problem, t)}
						</span>
					))}
				</span>
			),
	},
	{
		id: "expiring",
		header: t(`${key}.expiring`),
		cell: (entry) =>
			entry.expiring.length === 0 ? (
				t(`${key}.none`)
			) : (
				<span className="flex flex-col gap-1">
					{entry.expiring.map((skill) => (
						<span key={skill.skillId}>
							{t(`${key}.expiresOn`, {
								skill: skill.skillName,
								date: formatDate(skill.expiresOn, locale),
							})}
						</span>
					))}
				</span>
			),
		hideBelow: "md",
	},
];
