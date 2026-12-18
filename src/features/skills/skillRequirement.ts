import type { TFunction } from "i18next";
import { z } from "zod";
import type { GradeSummary } from "@/common/schemas";
import type { IsoDate } from "@/components/forms/Calendar";
import {
	SKILL_REQUIRED_FOR_CHOICES,
	SKILL_REQUIRED_FROM_AGE_MAX,
	type ChosenSkillRequiredFor,
	type Skill,
	type SkillBody,
} from "@/features/skills/api";

/*
 * Who a skill is required for, as the skill dialog holds it and as the API
 * takes it, pure. The API owns the rule; these mirror it so the form says
 * what is missing before it is sent.
 */

const key = "organisation.skills.requirement";

/** The requirement fields as the form holds them; the age is typed as text, empty for any age. */
export type RequirementValue = {
	requiredFor: ChosenSkillRequiredFor;
	gradeIds: Array<string>;
	/** Empty for always. */
	from: IsoDate;
	fromAge: string;
};

/** Mirrors the API: chosen grades need at least one, and an age is a whole number from 1 to 99. */
export const requirementSchema = (
	t: TFunction
): z.ZodType<RequirementValue, RequirementValue> =>
	z
		.object({
			requiredFor: z.enum(SKILL_REQUIRED_FOR_CHOICES),
			gradeIds: z.array(z.string()),
			from: z.string(),
			fromAge: z.string().trim(),
		})
		.superRefine(({ requiredFor, gradeIds, fromAge }, context) => {
			if (requiredFor === "GRADES" && gradeIds.length === 0)
				context.addIssue({
					code: "custom",
					path: ["gradeIds"],
					message: t(`${key}.gradesRequired`),
				});
			const age = Number(fromAge);
			if (
				fromAge !== "" &&
				!(
					Number.isInteger(age) &&
					age >= 1 &&
					age <= SKILL_REQUIRED_FROM_AGE_MAX
				)
			)
				context.addIssue({
					code: "custom",
					path: ["fromAge"],
					message: t(`${key}.fromAgeRange`),
				});
		});

/** Where the form starts: the skill's requirement, or nobody for a new skill or one newer than the app. */
export const requirementValueOf = (skill?: Skill): RequirementValue => {
	if (
		!skill ||
		skill.requiredFor === "UNKNOWN" ||
		skill.requiredFor === "NOBODY"
	)
		return { requiredFor: "NOBODY", gradeIds: [], from: "", fromAge: "" };
	return {
		requiredFor: skill.requiredFor,
		gradeIds: skill.requiredGrades.map((grade) => grade.gradeId),
		from: skill.requiredFrom ?? "",
		fromAge:
			skill.requiredFromAge === null ? "" : String(skill.requiredFromAge),
	};
};

/** What the form sends: grades only for chosen grades, and a date or age only when someone must hold it. */
export const requirementBody = ({
	requiredFor,
	gradeIds,
	from,
	fromAge,
}: RequirementValue): Pick<
	SkillBody,
	"requiredFor" | "requiredGradeIds" | "requiredFrom" | "requiredFromAge"
> => ({
	requiredFor,
	requiredGradeIds: requiredFor === "GRADES" ? gradeIds : [],
	requiredFrom: requiredFor !== "NOBODY" && from !== "" ? from : null,
	requiredFromAge:
		requiredFor !== "NOBODY" && fromAge.trim() !== "" ? Number(fromAge) : null,
});

/** The ids ticked once "this grade and above" is added: those already ticked, the grade, and every grade ranked above it. */
export const withGradeAndAbove = (
	ticked: ReadonlyArray<string>,
	grades: ReadonlyArray<GradeSummary>,
	gradeId: string
): Array<string> => {
	const chosen = grades.find((grade) => grade.gradeId === gradeId);
	if (!chosen) return [...ticked];
	const atOrAbove = grades
		.filter((grade) => grade.rank >= chosen.rank)
		.map((grade) => grade.gradeId);
	return [...new Set([...ticked, ...atOrAbove])];
};

/** Who must hold a skill, in a few words for its row: "Everyone", "SO, SSO", "60+" or "SO · 60+"; "—" when nobody. */
export const requirementLabel = (skill: Skill, t: TFunction): string => {
	if (skill.requiredFor === "NOBODY" || skill.requiredFor === "UNKNOWN")
		return t(`${key}.nobodyShort`);
	const age = skill.requiredFromAge;
	if (skill.requiredFor === "EVERYONE")
		return age === null
			? t(`${key}.everyoneShort`)
			: t(`${key}.fromAgeShort`, { age });
	const grades = skill.requiredGrades.map((grade) => grade.code).join(", ");
	return age === null
		? grades
		: t(`${key}.gradesFromAgeShort`, { grades, age });
};
