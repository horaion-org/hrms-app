/**
 * The refusals of the sites API, as `"<status> <errorCode>"`. Every code is
 * named here once, so a code the API settles on differently is a one-line
 * change. The dialogs that word them (parts 2 and 3) read them from here.
 */
export const SITE_REFUSAL_CODES = {
	siteNotFound: "404 SITE_NOT_FOUND",
	siteCodeConflict: "409 SITE_CODE_CONFLICT",
	invalidSiteCode: "400 INVALID_SITE_CODE",
	invalidSiteName: "400 INVALID_SITE_NAME",
	postNotFound: "404 POST_NOT_FOUND",
	postCodeConflict: "409 POST_CODE_CONFLICT",
	postDepartmentOutsideSiteBranch: "400 POST_DEPARTMENT_OUTSIDE_SITE_BRANCH",
} as const;
