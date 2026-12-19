import type { TFunction } from "i18next";
import { z } from "zod";
import { weekdaySchema, type Weekday } from "@/common/weekdays";
import {
	UNIT_NAME_PATTERN,
	unitNameSchema,
} from "@/features/organisation/createSchemas";
import {
	NAME_LIMITS,
	NAME_MIN_LENGTH,
} from "@/features/organisation/nameSchema";
import {
	OFFICERS_PER_SHIFT_MAX,
	POST_CODE_MAX_LENGTH,
	type Post,
	type SavePostBody,
} from "@/features/sites/api";
import {
	PRESETS,
	type PresetKey,
	type ShiftSlot,
} from "@/features/sites/shiftPresets";

const key = "organisation.sites.postDialog";

/** The longest post type the API keeps. */
export const POST_TYPE_MAX_LENGTH = 40;
/** The most skills one post may require. */
export const REQUIRED_SKILLS_MAX = 20;
/** The statuses a post can be given here. */
export const POST_STATUSES = ["ACTIVE", "INACTIVE"] as const;
/** The presets in the order the dialog offers them. */
export const PRESET_KEYS: ReadonlyArray<PresetKey> = [
	"dayNight12",
	"threeEight",
	"dayOnly",
	"custom",
];

/** The post form as typed; `minimumGradeId` empty means any grade. */
export type PostValues = {
	code: string;
	name: string;
	postType: string;
	departmentId: string;
	officersPerShift: number;
	minimumGradeId: string;
	requiredSkillIds: Array<string>;
	status: (typeof POST_STATUSES)[number];
	/** Create only: the shifts to make with the post. */
	preset: PresetKey;
	customStart: string;
	customEnd: string;
	customDays: Array<Weekday>;
	/** Edit only: give the post's shifts the job titles its new minimum grade allows. */
	retitleShifts: boolean;
};

/** Mirrors the API's rules for a post; whether the code is free stays the API's decision. */
export const postSchema = (t: TFunction): z.ZodType<PostValues, PostValues> =>
	z.object({
		code: z
			.string()
			.trim()
			.min(1, t(`${key}.codeRequired`))
			.min(NAME_MIN_LENGTH, t(`${key}.codeLength`))
			.max(POST_CODE_MAX_LENGTH, t(`${key}.codeLength`))
			.regex(UNIT_NAME_PATTERN, t(`${key}.codeRejected`)),
		name: unitNameSchema({
			required: t(`${key}.nameRequired`),
			length: t(`${key}.nameLength`, NAME_LIMITS),
			characters: t(`${key}.nameRejected`),
		}),
		postType: z
			.string()
			.trim()
			.min(1, t(`${key}.typeRequired`))
			.max(POST_TYPE_MAX_LENGTH, t(`${key}.typeRequired`)),
		departmentId: z.string().min(1, t(`${key}.departmentRequired`)),
		officersPerShift: z.number().int().min(1).max(OFFICERS_PER_SHIFT_MAX),
		minimumGradeId: z.string(),
		requiredSkillIds: z
			.array(z.string())
			.max(REQUIRED_SKILLS_MAX, t(`${key}.skillsMax`)),
		status: z.enum(POST_STATUSES),
		preset: z.enum(["dayNight12", "threeEight", "dayOnly", "custom"]),
		customStart: z.string(),
		customEnd: z.string(),
		customDays: z.array(weekdaySchema),
		retitleShifts: z.boolean(),
	});

/** Where the form starts: the post being edited, or a new active one with day and night shifts. */
export const initialPostValues = (editing: Post | undefined): PostValues => {
	const custom = PRESETS.custom[0];
	return {
		code: editing?.code ?? "",
		name: editing?.name ?? "",
		postType: editing?.postType ?? "",
		departmentId: editing?.departmentId ?? "",
		officersPerShift: editing?.officersPerShift ?? 1,
		minimumGradeId: editing?.minimumGrade?.gradeId ?? "",
		requiredSkillIds:
			editing?.requiredSkills.map((skill) => skill.skillId) ?? [],
		status: editing?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
		preset: "dayNight12",
		customStart: custom?.start ?? "09:00",
		customEnd: custom?.end ?? "17:00",
		customDays: [...(custom?.days ?? [])],
		retitleShifts: true,
	};
};

/** What the form sends for the post itself. */
export const postBodyOf = (values: PostValues): SavePostBody => ({
	code: values.code,
	name: values.name,
	postType: values.postType,
	departmentId: values.departmentId,
	officersPerShift: values.officersPerShift,
	minimumGradeId: values.minimumGradeId || null,
	requiredSkillIds: values.requiredSkillIds,
});

/** The chosen preset's shifts; the custom one takes the form's times and days. */
export const slotsOf = (values: PostValues): ReadonlyArray<ShiftSlot> =>
	values.preset === "custom"
		? PRESETS.custom.map((slot) => ({
				...slot,
				start: values.customStart,
				end: values.customEnd,
				days: values.customDays,
			}))
		: PRESETS[values.preset];
