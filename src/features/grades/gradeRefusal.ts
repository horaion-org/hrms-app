import type { TFunction } from "i18next";
import { mapRefusal, type Refusal } from "@/common/refusal";

/**
 * The refusals of the grades API and of a person's grades, as
 * `"<status> <errorCode>"`. Every code is named here once, so a code the
 * API settles on differently is a one-line change.
 */
export const GRADE_REFUSAL_CODES = {
	notFound: "404 GRADE_NOT_FOUND",
	inactive: "409 GRADE_INACTIVE",
	codeConflict: "409 GRADE_CODE_CONFLICT",
	invalidOrder: "400 INVALID_GRADE_ORDER",
	invalidCode: "400 INVALID_GRADE_CODE",
	invalidName: "400 INVALID_GRADE_NAME",
	memberGradeDateTaken: "409 MEMBER_GRADE_DATE_TAKEN",
	memberGradeNotFound: "404 MEMBER_GRADE_NOT_FOUND",
} as const;

const codes = GRADE_REFUSAL_CODES;
const key = "organisation.grades";

/** The grade dialog's fields a refusal can land on. */
export type GradeField = "code" | "name" | "monthsInGradeBelow";

/** A refused grade create or edit, in the app's words; server codes only choose the copy. */
export const gradeDialogRefusal = (
	error: unknown,
	code: string,
	editing: boolean,
	t: TFunction
): Refusal<GradeField> =>
	mapRefusal<GradeField>(error, {
		codes: {
			[codes.codeConflict]: {
				field: "code",
				message: t(`${key}.refusal.codeConflict`, { code: code.trim() }),
			},
			[codes.invalidCode]: {
				field: "code",
				message: t(`${key}.refusal.invalidCode`),
			},
			[codes.invalidName]: {
				field: "name",
				message: t(`${key}.refusal.invalidName`),
			},
		},
		alerts: { [codes.notFound]: t(`${key}.refusal.notFound`) },
		fieldErrors: {
			code: { field: "code", message: t(`${key}.refusal.invalidCode`) },
			name: { field: "name", message: t(`${key}.refusal.invalidName`) },
			monthsInGradeBelow: {
				field: "monthsInGradeBelow",
				message: t(`${key}.dialog.monthsRange`),
			},
		},
		forbidden: t(
			editing ? `${key}.dialog.editForbidden` : `${key}.dialog.forbidden`
		),
		stillUpdating: t("organisation.stillUpdatingWrite"),
		failed: t(editing ? `${key}.dialog.editFailed` : `${key}.dialog.failed`),
	});

/** A refused reorder, in one sentence. */
export const gradeOrderRefusal = (error: unknown, t: TFunction): string =>
	mapRefusal(error, {
		alerts: { [codes.invalidOrder]: t(`${key}.refusal.invalidOrder`) },
		forbidden: t(`${key}.moveForbidden`),
		stillUpdating: t("organisation.stillUpdatingWrite"),
		failed: t(`${key}.moveFailed`),
	}).message ?? t(`${key}.moveFailed`);

/** The fields a refused grade entry can land on. */
export type MemberGradeField = "gradeId" | "effectiveFrom";

/** A refused grade entry for one person, in the app's words. */
export const memberGradeRefusal = (
	error: unknown,
	t: TFunction
): Refusal<MemberGradeField> =>
	mapRefusal<MemberGradeField>(error, {
		codes: {
			[codes.memberGradeDateTaken]: {
				field: "effectiveFrom",
				message: t(`${key}.refusal.memberGradeDateTaken`),
			},
			[codes.notFound]: {
				field: "gradeId",
				message: t(`${key}.refusal.notFound`),
			},
			[codes.inactive]: {
				field: "gradeId",
				message: t(`${key}.refusal.inactive`),
			},
		},
		forbidden: t("people.grades.forbidden"),
		stillUpdating: t("organisation.stillUpdatingWrite"),
		failed: t("people.grades.dialog.failed"),
	});

/** A refused removal of one grade entry, in one sentence. */
export const memberGradeRemovalRefusal = (
	error: unknown,
	t: TFunction
): string =>
	mapRefusal(error, {
		alerts: {
			[codes.memberGradeNotFound]: t(`${key}.refusal.memberGradeNotFound`),
		},
		forbidden: t("people.grades.forbidden"),
		stillUpdating: t("organisation.stillUpdatingWrite"),
		failed: t("people.grades.removeFailed"),
	}).message ?? t("people.grades.removeFailed");
