import { z } from "zod";
import { apiRequest, apiRequestVoid } from "@/common/api-client";
import { companyPath } from "@/common/companyPath";
import { gradeSummarySchema } from "@/common/schemas";
import type { IsoDate } from "@/components/forms/Calendar";

/*
 * The company's grade ladder (the API's ADR-0161), lowest rank first, and the
 * grade each person holds from a date. The ladder is read under
 * `member_profile:read` anywhere and kept under the `skill` keys,
 * company-wide; a person's grades stay under `member_profile`, at their unit.
 */

// A status a newer API adds reads as UNKNOWN instead of failing the whole answer.
const gradeStatusSchema = z
	.enum(["ACTIVE", "INACTIVE", "UNKNOWN"])
	.catch("UNKNOWN");

/** A grade's lifecycle; an inactive grade is kept on the ladder and given to no one new. */
export type GradeStatus = z.infer<typeof gradeStatusSchema>;

/** The longest grade code the API keeps. */
export const GRADE_CODE_MAX_LENGTH = 16;
/** The most months in the grade below a grade may ask for. */
export const GRADE_MONTHS_MAX = 120;

const gradeSchema = z.object({
	gradeId: z.string(),
	/** The short code, such as SO. */
	code: z.string(),
	name: z.string(),
	/** The place on the ladder, 1 being the lowest. */
	rank: z.number().int(),
	/** The least months in the grade below before this one; `null` when none. */
	monthsInGradeBelow: z.number().int().nullable(),
	status: gradeStatusSchema,
});

/** One rung of the company's grade ladder. */
export type Grade = z.infer<typeof gradeSchema>;

const memberGradeSchema = z.object({
	/** The entry's own id. */
	id: z.string(),
	/** `null` only if the grade can no longer be found. */
	grade: gradeSummarySchema.nullable(),
	effectiveFrom: z.string(),
});

/** One grade a person holds, from a date. */
export type MemberGrade = z.infer<typeof memberGradeSchema>;

/** What creating a grade sends. */
export type GradeBody = {
	code: string;
	name: string;
	monthsInGradeBelow: number | null;
};

/** What updating a grade sends: its fields and the status to keep or set. */
export type UpdateGradeBody = GradeBody & { status: "ACTIVE" | "INACTIVE" };

const gradesPath = (companyId: string): string =>
	`${companyPath(companyId)}/grades`;

/** The whole ladder, lowest rank first. */
export const fetchGrades = (
	companyId: string,
	signal?: AbortSignal
): Promise<Array<Grade>> =>
	apiRequest(gradesPath(companyId), z.array(gradeSchema), { signal });

/** Adds an active grade at the top of the ladder. */
export const createGrade = (
	companyId: string,
	body: GradeBody
): Promise<Grade> =>
	apiRequest(gradesPath(companyId), gradeSchema, { method: "POST", body });

/** Replaces a grade's fields and status. */
export const updateGrade = (
	companyId: string,
	gradeId: string,
	body: UpdateGradeBody
): Promise<Grade> =>
	apiRequest(
		`${gradesPath(companyId)}/${encodeURIComponent(gradeId)}`,
		gradeSchema,
		{ method: "PUT", body }
	);

/** Sets the ladder's order from every grade's id, lowest first, and answers the ladder as it now is. */
export const reorderGrades = (
	companyId: string,
	gradeIds: ReadonlyArray<string>
): Promise<Array<Grade>> =>
	apiRequest(`${gradesPath(companyId)}/order`, z.array(gradeSchema), {
		method: "PUT",
		body: { gradeIds },
	});

const memberGradesPath = (companyId: string, membershipId: string): string =>
	`${companyPath(companyId)}/member-profiles/${encodeURIComponent(membershipId)}/grades`;

/** A person's grades, newest first. */
export const fetchMemberGrades = (
	companyId: string,
	membershipId: string,
	signal?: AbortSignal
): Promise<Array<MemberGrade>> =>
	apiRequest(
		memberGradesPath(companyId, membershipId),
		z.array(memberGradeSchema),
		{ signal }
	);

/** Records that a person holds a grade from a day. */
export const addMemberGrade = (
	companyId: string,
	membershipId: string,
	body: { gradeId: string; effectiveFrom: IsoDate }
): Promise<MemberGrade> =>
	apiRequest(memberGradesPath(companyId, membershipId), memberGradeSchema, {
		method: "POST",
		body,
	});

/** Removes one entry of a person's grades. */
export const removeMemberGrade = (
	companyId: string,
	membershipId: string,
	entryId: string
): Promise<void> =>
	apiRequestVoid(
		`${memberGradesPath(companyId, membershipId)}/${encodeURIComponent(entryId)}`,
		{ method: "DELETE" }
	);
