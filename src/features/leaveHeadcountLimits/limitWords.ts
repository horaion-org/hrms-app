import dayjs from "dayjs";
import type { TFunction } from "i18next";
import { formatDate } from "@/components/forms/Calendar";
import type { LimitAppliesTo } from "@/features/leave/leaveHeadcountLimit";
import type { LeaveHeadcountLimit } from "@/features/leaveHeadcountLimits/api";
import { reachLabel, reachOf } from "@/features/workspace/unitReach";

const key = "settings.leave.headcountLimits.words";

/** The three lists that say who a limit applies to; at most one has rows. */
export type LimitReach = Pick<
	LeaveHeadcountLimit,
	"appliesToBranches" | "appliesToDepartments" | "appliesToJobTitles"
>;

/** When a limit counts: always, or between two dates, once or every year. */
export type LimitPeriod = Pick<
	LeaveHeadcountLimit,
	"periodStartDate" | "periodEndDate" | "repeatsEveryYear"
>;

/** The names sorted, each once: two Departments may share a job title's name. */
const distinctNames = (names: ReadonlyArray<string>): Array<string> =>
	[...new Set(names)].sort((first, second) => first.localeCompare(second));

/** Who a limit applies to by name, the shape its sentence takes. */
export const limitAppliesTo = (limit: LimitReach): LimitAppliesTo => {
	if (limit.appliesToJobTitles.length > 0)
		return {
			kind: "JOB_TITLES",
			names: distinctNames(
				limit.appliesToJobTitles.map((title) => title.jobTitleName)
			),
		};
	switch (reachOf(limit)) {
		case "DEPARTMENTS":
			return {
				kind: "DEPARTMENTS",
				names: distinctNames(
					limit.appliesToDepartments.map((unit) => unit.departmentName)
				),
			};
		case "BRANCHES":
			return {
				kind: "BRANCHES",
				names: distinctNames(
					limit.appliesToBranches.map((unit) => unit.branchName)
				),
			};
		case "COMPANY":
			return { kind: "WHOLE_COMPANY", names: [] };
	}
};

/** Where a limit applies: "Whole company", its Branches or Departments, or its job titles' Departments. */
export const limitWhere = (limit: LimitReach, t: TFunction): string => {
	if (limit.appliesToJobTitles.length > 0)
		return distinctNames(
			limit.appliesToJobTitles.map((title) => title.departmentName)
		).join(", ");
	return reachOf(limit) === "COMPANY"
		? t("workspace.unitReach.choices.COMPANY")
		: reachLabel(limit, t);
};

/** A date's day and month in the person's language, e.g. "20 Jan". */
const dayAndMonth = (date: string, language: string): string =>
	new Intl.DateTimeFormat(language, { day: "numeric", month: "short" }).format(
		dayjs(date).toDate()
	);

/** When a limit counts: "Always", "24 Dec 2026 – 26 Dec 2026", or "20 Jan to 5 Feb, every year". */
export const limitWhen = (
	{ periodStartDate, periodEndDate, repeatsEveryYear }: LimitPeriod,
	t: TFunction,
	language: string
): string => {
	if (periodStartDate === null || periodEndDate === null)
		return t(`${key}.always`);
	return repeatsEveryYear
		? t(`${key}.everyYear`, {
				start: dayAndMonth(periodStartDate, language),
				end: dayAndMonth(periodEndDate, language),
			})
		: t(`${key}.period`, {
				start: formatDate(periodStartDate, language),
				end: formatDate(periodEndDate, language),
			});
};
