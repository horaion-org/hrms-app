import type { TFunction } from "i18next";
import { mapRefusal, type Refusal } from "@/common/refusal";

/** The dialog's fields a refusal can land on. */
export type LeaveHeadcountLimitField = "periodEndDate" | "countedLeaveTypeIds";

/** The refusals of changing a limit, as `"<status> <errorCode>"`, each named here once. */
const codes = {
	/** Deleted since, or not the caller's to see. */
	notFound: "404 LEAVE_HEADCOUNT_LIMIT_NOT_FOUND",
	/** The caller's permission does not cover everything the limit applies to. */
	notCovered: "403 LEAVE_HEADCOUNT_LIMIT_NOT_COVERED",
	invalidPeriod: "400 INVALID_LEAVE_HEADCOUNT_LIMIT_PERIOD",
	/** Units and job titles mixed, or a job title of no use to the company. */
	invalidReach: "400 INVALID_LEAVE_HEADCOUNT_LIMIT_REACH",
	/** A Branch or Department that no longer exists. */
	invalidUnit: "400 INVALID_UNIT_REACH",
	invalidLeaveTypes: "400 INVALID_COUNTED_LEAVE_TYPES",
} as const;

const key = "settings.leave.headcountLimits.refusal";

/** Why adding or changing a limit was refused. Server codes select frontend-owned copy. */
export const saveLimitRefusal = (
	error: unknown,
	t: TFunction
): Refusal<LeaveHeadcountLimitField> => {
	const period = {
		field: "periodEndDate",
		message: t(`${key}.period`),
	} as const;
	const leaveTypes = {
		field: "countedLeaveTypeIds",
		message: t(`${key}.leaveTypes`),
	} as const;
	return mapRefusal<LeaveHeadcountLimitField>(error, {
		codes: {
			[codes.invalidPeriod]: period,
			[codes.invalidLeaveTypes]: leaveTypes,
		},
		alerts: {
			[codes.notFound]: t(`${key}.gone`),
			[codes.notCovered]: t(`${key}.notCovered`),
			[codes.invalidReach]: t(`${key}.reach`),
			[codes.invalidUnit]: t(`${key}.unitGone`),
		},
		fieldErrors: {
			periodStartDate: period,
			periodEndDate: period,
			countedLeaveTypeIds: leaveTypes,
		},
		forbidden: t(`${key}.forbidden`),
		failed: t(`${key}.saveFailed`),
	});
};

/** Why deleting a limit was refused, as one line for its confirmation. */
export const deleteLimitRefusal = (
	error: unknown,
	t: TFunction
): string | undefined =>
	mapRefusal<never>(error, {
		alerts: {
			[codes.notFound]: t(`${key}.gone`),
			[codes.notCovered]: t(`${key}.notCovered`),
		},
		forbidden: t(`${key}.forbidden`),
		failed: t(`${key}.deleteFailed`),
	}).message;
