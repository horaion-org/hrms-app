import i18n from "i18next";
import { describe, expect, it } from "vitest";
import "@/common/i18n";
import { ApiProblemError } from "@/common/problem";
import {
	deleteLimitRefusal,
	saveLimitRefusal,
} from "@/features/leaveHeadcountLimits/leaveHeadcountLimitRefusal";

const t = i18n.getFixedT("en");
const problem = (
	status: number,
	errorCode?: string,
	fieldErrors: Array<{ field: string; message: string }> = []
): ApiProblemError =>
	new ApiProblemError({
		status,
		message: "refused",
		errorCode,
		fieldErrors,
		reason: "http",
	});

describe("saveLimitRefusal", () => {
	it.each([
		[
			problem(404, "LEAVE_HEADCOUNT_LIMIT_NOT_FOUND"),
			"This limit no longer exists.",
		],
		[
			problem(403, "LEAVE_HEADCOUNT_LIMIT_NOT_COVERED"),
			"You can only set limits for your own branches or departments.",
		],
		[
			problem(400, "INVALID_LEAVE_HEADCOUNT_LIMIT_REACH"),
			"Choose who this applies to again.",
		],
		[
			problem(400, "INVALID_UNIT_REACH"),
			"A branch or department you chose no longer exists. Choose again.",
		],
		[problem(403), "You no longer have permission to change these limits."],
		[new TypeError("offline"), "We couldn’t save the limit. Try again."],
	])("shows %s as the dialog's alert", (error, message) => {
		expect(saveLimitRefusal(error, t)).toMatchObject({ fields: {}, message });
	});

	it.each([
		[
			problem(400, "INVALID_LEAVE_HEADCOUNT_LIMIT_PERIOD"),
			{ periodEndDate: "Check the dates." },
		],
		[
			problem(400, "INVALID_COUNTED_LEAVE_TYPES"),
			{ countedLeaveTypeIds: "Choose the leave types again." },
		],
		[
			problem(400, undefined, [
				{ field: "periodStartDate", message: "server prose" },
			]),
			{ periodEndDate: "Check the dates." },
		],
	])("shows %s on its field", (error, fields) => {
		const refusal = saveLimitRefusal(error, t);
		expect(refusal.fields).toEqual(fields);
		expect(refusal.message).toBeUndefined();
	});
});

describe("deleteLimitRefusal", () => {
	it.each([
		[
			problem(404, "LEAVE_HEADCOUNT_LIMIT_NOT_FOUND"),
			"This limit no longer exists.",
		],
		[
			problem(403, "LEAVE_HEADCOUNT_LIMIT_NOT_COVERED"),
			"You can only set limits for your own branches or departments.",
		],
		[problem(403), "You no longer have permission to change these limits."],
		[problem(500), "We couldn’t delete the limit. Try again."],
	])("words %s", (error, message) => {
		expect(deleteLimitRefusal(error, t)).toBe(message);
	});
});
