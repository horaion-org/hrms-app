import type { TFunction } from "i18next";
import { z } from "zod";
import {
	GRADE_CODE_MAX_LENGTH,
	GRADE_MONTHS_MAX,
	type Grade,
	type GradeBody,
} from "@/features/grades/api";
import {
	UNIT_NAME_PATTERN,
	unitNameSchema,
} from "@/features/organisation/createSchemas";
import {
	NAME_LIMITS,
	NAME_MIN_LENGTH,
} from "@/features/organisation/nameSchema";

const key = "organisation.grades.dialog";

/** The statuses a grade can be given here. */
export const GRADE_STATUSES = ["ACTIVE", "INACTIVE"] as const;

/** Mirrors the API's rules for a grade; whether the code is free stays the API's decision. */
export const gradeSchema = (
	t: TFunction
): z.ZodObject<{
	code: z.ZodString;
	name: z.ZodString;
	monthsInGradeBelow: z.ZodString;
	status: z.ZodEnum<{ ACTIVE: "ACTIVE"; INACTIVE: "INACTIVE" }>;
}> =>
	z.object({
		// The unit-name rule with a shorter limit, as the API's grade code is.
		code: z
			.string()
			.trim()
			.min(1, t(`${key}.codeRequired`))
			.min(NAME_MIN_LENGTH, t(`${key}.codeLength`))
			.max(GRADE_CODE_MAX_LENGTH, t(`${key}.codeLength`))
			.regex(UNIT_NAME_PATTERN, t(`${key}.codeCharacters`)),
		name: unitNameSchema({
			required: t(`${key}.nameRequired`),
			length: t(`${key}.nameLength`, NAME_LIMITS),
			characters: t(`${key}.nameCharacters`),
		}),
		// Typed as text; empty means none asked.
		monthsInGradeBelow: z
			.string()
			.trim()
			.refine(
				(value) => {
					if (value === "") return true;
					const months = Number(value);
					return (
						Number.isInteger(months) &&
						months >= 0 &&
						months <= GRADE_MONTHS_MAX
					);
				},
				t(`${key}.monthsRange`)
			),
		status: z.enum(GRADE_STATUSES),
	});

export type GradeValues = z.infer<ReturnType<typeof gradeSchema>>;

/** Where the form starts: the grade being edited, or an empty active one. */
export const initialGradeValues = (
	editing: Grade | undefined
): GradeValues => ({
	code: editing?.code ?? "",
	name: editing?.name ?? "",
	monthsInGradeBelow:
		editing?.monthsInGradeBelow === null ||
		editing?.monthsInGradeBelow === undefined
			? ""
			: String(editing.monthsInGradeBelow),
	status: editing?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
});

/** What the form sends: an empty months field as none. */
export const gradeBodyOf = (values: GradeValues): GradeBody => ({
	code: values.code,
	name: values.name,
	monthsInGradeBelow:
		values.monthsInGradeBelow === "" ? null : Number(values.monthsInGradeBelow),
});
