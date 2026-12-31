import dayjs from "dayjs";
import type { TFunction } from "i18next";
import { z } from "zod";
import { ISO_DATE_FORMAT } from "@/common/isoDate";
import { LEAVE_HEADCOUNT_LIMIT_ACTIONS } from "@/features/leave/leaveHeadcountLimit";
import type { ManageableReach } from "@/features/leaveDurations/manageableReach";
import type {
	LeaveHeadcountLimit,
	LeaveHeadcountLimitBody,
	LeaveTypeChoice,
} from "@/features/leaveHeadcountLimits/api";
import {
	reachValueOf,
	unitReachBody,
	unitReachSchema,
	type UnitReachValue,
} from "@/features/workspace/unitReach";

const key = "settings.leave.headcountLimitDialog";

/** Whether a limit counts on every day, or only between two dates. */
export const LIMIT_PERIODS = ["ALWAYS", "BETWEEN_DATES"] as const;

/** The number a new limit starts with. */
const FIRST_MAX_PEOPLE = 2;

/** What the dialog's form holds. */
export type LeaveHeadcountLimitValues = {
	maxPeopleOnLeave: number;
	/** The whole company while the limit is by job title, so no unit is asked for or sent. */
	reach: UnitReachValue;
	byJobTitle: boolean;
	jobTitleIds: Array<string>;
	period: (typeof LIMIT_PERIODS)[number];
	/** "" while no date is chosen. */
	periodStartDate: string;
	periodEndDate: string;
	repeatsEveryYear: boolean;
	countedLeaveTypeIds: Array<string>;
	actionWhenLimitReached: LeaveHeadcountLimitBody["actionWhenLimitReached"];
};

/** A period that repeats must end before the same date a year after it starts. */
const isShorterThanAYear = (start: string, end: string): boolean =>
	end < dayjs(start).add(1, "year").format(ISO_DATE_FORMAT);

/** Mirrors the API's rules for a leave headcount limit. */
export const leaveHeadcountLimitSchema = (
	t: TFunction
): z.ZodType<LeaveHeadcountLimitValues, LeaveHeadcountLimitValues> =>
	z
		.object({
			maxPeopleOnLeave: z.number().int().nonnegative(),
			reach: unitReachSchema(t),
			byJobTitle: z.boolean(),
			jobTitleIds: z.array(z.string()),
			period: z.enum(LIMIT_PERIODS),
			periodStartDate: z.string(),
			periodEndDate: z.string(),
			repeatsEveryYear: z.boolean(),
			countedLeaveTypeIds: z
				.array(z.string())
				.min(1, t(`${key}.leaveTypesRequired`)),
			actionWhenLimitReached: z.enum(LEAVE_HEADCOUNT_LIMIT_ACTIONS),
		})
		.superRefine((values, context) => {
			const refuse = (
				field: keyof LeaveHeadcountLimitValues,
				message: string
			): void => {
				context.addIssue({ code: "custom", path: [field], message });
			};
			if (values.byJobTitle && values.jobTitleIds.length === 0)
				refuse("jobTitleIds", t(`${key}.jobTitlesRequired`));
			if (values.period === "ALWAYS") return;
			const { periodStartDate: start, periodEndDate: end } = values;
			if (!start) refuse("periodStartDate", t(`${key}.dateRequired`));
			if (!end) refuse("periodEndDate", t(`${key}.dateRequired`));
			if (!start || !end) return;
			if (end < start) refuse("periodEndDate", t(`${key}.endBeforeStart`));
			else if (values.repeatsEveryYear && !isShorterThanAYear(start, end))
				refuse("periodEndDate", t(`${key}.repeatTooLong`));
		});

/**
 * Where the form starts: the limit being edited, or a new one that blocks,
 * always, counting every leave type, on the first reach the person may save,
 * with their only Department picked when they hold just one.
 */
export const initialLeaveHeadcountLimitValues = (
	editing: LeaveHeadcountLimit | undefined,
	reach: ManageableReach,
	leaveTypes: ReadonlyArray<LeaveTypeChoice>
): LeaveHeadcountLimitValues => {
	if (editing)
		return {
			maxPeopleOnLeave: editing.maxPeopleOnLeave,
			reach: reachValueOf(editing),
			byJobTitle: editing.appliesToJobTitles.length > 0,
			jobTitleIds: editing.appliesToJobTitles.map((title) => title.jobTitleId),
			period: editing.periodStartDate === null ? "ALWAYS" : "BETWEEN_DATES",
			periodStartDate: editing.periodStartDate ?? "",
			periodEndDate: editing.periodEndDate ?? "",
			repeatsEveryYear: editing.repeatsEveryYear,
			countedLeaveTypeIds: editing.countedLeaveTypes.map(
				(type) => type.leaveTypeId
			),
			actionWhenLimitReached:
				editing.actionWhenLimitReached === "ALLOW_WITH_WARNING"
					? "ALLOW_WITH_WARNING"
					: "BLOCK_REQUEST",
		};
	const appliesTo = reach.reaches[0] ?? "COMPANY";
	const { departments } = reach.choices;
	const onlyDepartment =
		appliesTo === "DEPARTMENTS" && departments.length === 1
			? departments.map((department) => department.departmentId)
			: [];
	return {
		maxPeopleOnLeave: FIRST_MAX_PEOPLE,
		reach: { appliesTo, branchIds: [], departmentIds: onlyDepartment },
		byJobTitle: false,
		jobTitleIds: [],
		period: "ALWAYS",
		periodStartDate: "",
		periodEndDate: "",
		repeatsEveryYear: false,
		countedLeaveTypeIds: leaveTypes.map((type) => type.leaveTypeId),
		actionWhenLimitReached: "BLOCK_REQUEST",
	};
};

/** What the form sends: only the chosen kind's ids, and no dates for a limit that always counts. */
export const leaveHeadcountLimitBodyOf = (
	values: LeaveHeadcountLimitValues
): LeaveHeadcountLimitBody => {
	const betweenDates = values.period === "BETWEEN_DATES";
	return {
		maxPeopleOnLeave: values.maxPeopleOnLeave,
		...unitReachBody(values.reach),
		appliesToJobTitleIds: values.byJobTitle ? values.jobTitleIds : [],
		periodStartDate: betweenDates ? values.periodStartDate : null,
		periodEndDate: betweenDates ? values.periodEndDate : null,
		repeatsEveryYear: betweenDates && values.repeatsEveryYear,
		countedLeaveTypeIds: values.countedLeaveTypeIds,
		actionWhenLimitReached: values.actionWhenLimitReached,
	};
};
