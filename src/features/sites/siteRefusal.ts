import type { TFunction } from "i18next";
import { mapRefusal, type Refusal } from "@/common/refusal";
import { shiftRefusal } from "@/features/scheduling/shifts/shiftRefusal";
import { ShiftNotSavedError } from "@/features/sites/saveInOrder";

/**
 * The refusals of the sites API, as `"<status> <errorCode>"`. Every code is
 * named here once, so a code the API settles on differently is a one-line
 * change.
 */
export const SITE_REFUSAL_CODES = {
	siteNotFound: "404 SITE_NOT_FOUND",
	siteCodeConflict: "409 SITE_CODE_CONFLICT",
	invalidSiteCode: "400 INVALID_SITE_CODE",
	invalidSiteName: "400 INVALID_SITE_NAME",
	siteSupervisorNotFound: "400 SITE_SUPERVISOR_NOT_FOUND",
	postNotFound: "404 POST_NOT_FOUND",
	postCodeConflict: "409 POST_CODE_CONFLICT",
	postDepartmentOutsideSiteBranch: "400 POST_DEPARTMENT_OUTSIDE_SITE_BRANCH",
	siteOfficerNotFound: "404 SITE_OFFICER_NOT_FOUND",
	siteOfficerMemberNotFound: "400 SITE_OFFICER_MEMBER_NOT_FOUND",
	siteOfficerExists: "409 SITE_OFFICER_EXISTS",
	invalidCoverageRange: "400 INVALID_COVERAGE_RANGE",
} as const;

const codes = SITE_REFUSAL_CODES;
const key = "organisation.sites";

/** The site dialog's fields a refusal can land on. */
export type SiteField = "code" | "name" | "clientName" | "address";

/** A refused site create or edit, in the app's words; server codes only choose the copy. */
export const siteDialogRefusal = (
	error: unknown,
	code: string,
	editing: boolean,
	t: TFunction
): Refusal<SiteField> =>
	mapRefusal<SiteField>(error, {
		codes: {
			[codes.siteCodeConflict]: {
				field: "code",
				message: t(`${key}.refusal.codeConflict`, { code: code.trim() }),
			},
			[codes.invalidSiteCode]: {
				field: "code",
				message: t(`${key}.refusal.invalidCode`),
			},
			[codes.invalidSiteName]: {
				field: "name",
				message: t(`${key}.refusal.invalidName`),
			},
		},
		alerts: {
			[codes.siteNotFound]: t(`${key}.refusal.notFound`),
			[codes.siteSupervisorNotFound]: t(`${key}.refusal.supervisorNotFound`),
		},
		fieldErrors: {
			code: { field: "code", message: t(`${key}.refusal.invalidCode`) },
			name: { field: "name", message: t(`${key}.refusal.invalidName`) },
			clientName: {
				field: "clientName",
				message: t(`${key}.dialog.textRejected`),
			},
			address: { field: "address", message: t(`${key}.dialog.textRejected`) },
		},
		forbidden: t(`${key}.dialog.forbidden`),
		stillUpdating: t("organisation.stillUpdatingWrite"),
		failed: t(editing ? `${key}.dialog.editFailed` : `${key}.dialog.failed`),
	});

/** The post dialog's fields a refusal can land on. */
export type PostField = "code" | "name" | "departmentId";

/** A refused post create or edit, in the app's words. */
export const postDialogRefusal = (
	error: unknown,
	code: string,
	editing: boolean,
	t: TFunction
): Refusal<PostField> =>
	mapRefusal<PostField>(error, {
		codes: {
			[codes.postCodeConflict]: {
				field: "code",
				message: t(`${key}.refusal.postCodeConflict`, { code: code.trim() }),
			},
			[codes.postDepartmentOutsideSiteBranch]: {
				field: "departmentId",
				message: t(`${key}.refusal.departmentOutsideBranch`),
			},
		},
		alerts: {
			[codes.postNotFound]: t(`${key}.refusal.postNotFound`),
			[codes.siteNotFound]: t(`${key}.refusal.notFound`),
		},
		fieldErrors: {
			code: { field: "code", message: t(`${key}.postDialog.codeRejected`) },
			name: { field: "name", message: t(`${key}.postDialog.nameRejected`) },
		},
		forbidden: t(`${key}.dialog.forbidden`),
		stillUpdating: t("organisation.stillUpdatingWrite"),
		failed: t(
			editing ? `${key}.postDialog.editFailed` : `${key}.postDialog.failed`
		),
	});

/**
 * A refused post save: the post's own refusal, or a shift of it the API
 * refused, named with the shift refusal's words.
 */
export const postSaveRefusal = (
	error: unknown,
	code: string,
	editing: boolean,
	t: TFunction
): Refusal<PostField> => {
	if (!(error instanceof ShiftNotSavedError))
		return postDialogRefusal(error, code, editing, t);
	const refused = shiftRefusal(error.reason, error.shiftName, editing, t);
	return {
		fields: {},
		refreshMembers: false,
		message: t(`${key}.postDialog.shiftNotSaved`, {
			name: error.shiftName,
			reason:
				refused.message ??
				Object.values(refused.fields)[0] ??
				t(`${key}.postDialog.shiftFailed`),
		}),
	};
};

/** The officer dialog's fields a refusal can land on. */
export type SiteOfficerField = "membershipId" | "note";

/** A refused officer entry, in the app's words; the note is never repeated in them. */
export const siteOfficerRefusal = (
	error: unknown,
	t: TFunction
): Refusal<SiteOfficerField> =>
	mapRefusal<SiteOfficerField>(error, {
		codes: {
			[codes.siteOfficerMemberNotFound]: {
				field: "membershipId",
				message: t(`${key}.officers.refusal.memberNotFound`),
			},
			[codes.siteOfficerExists]: {
				field: "membershipId",
				message: t(`${key}.officers.refusal.exists`),
			},
		},
		alerts: { [codes.siteNotFound]: t(`${key}.refusal.notFound`) },
		fieldErrors: {
			note: { field: "note", message: t(`${key}.officers.refusal.note`) },
		},
		forbidden: t(`${key}.dialog.forbidden`),
		stillUpdating: t("organisation.stillUpdatingWrite"),
		failed: t(`${key}.officers.failed`),
	});

/** A refused removal from a site's officers list, as the confirmation's alert. */
export const siteOfficerRemovalRefusal = (
	error: unknown,
	t: TFunction
): string =>
	mapRefusal(error, {
		alerts: {
			[codes.siteOfficerNotFound]: t(`${key}.officers.refusal.notFound`),
			[codes.siteNotFound]: t(`${key}.refusal.notFound`),
		},
		forbidden: t(`${key}.dialog.forbidden`),
		stillUpdating: t("organisation.stillUpdatingWrite"),
		failed: t(`${key}.officers.removeFailed`),
	}).message ?? t(`${key}.officers.removeFailed`);
