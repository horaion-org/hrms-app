import type { TFunction } from "i18next";
import { z } from "zod";

/*
 * A leave headcount limit: the most people who may be on leave on the same
 * day, for the whole company, chosen Branches, chosen Departments or chosen
 * job titles. Its shapes and its sentence are shared by the settings that
 * manage limits, the apply form and the approver's dialog.
 */

/** The actions a limit can be given, in the order the dialog offers them. */
export const LEAVE_HEADCOUNT_LIMIT_ACTIONS = [
	"BLOCK_REQUEST",
	"ALLOW_WITH_WARNING",
] as const;

// An action or a reach a newer API adds reads as UNKNOWN instead of failing the whole answer.
export const leaveHeadcountLimitActionSchema = z
	.enum([...LEAVE_HEADCOUNT_LIMIT_ACTIONS, "UNKNOWN"])
	.catch("UNKNOWN");

/** What happens on a full day: people cannot apply, or they can and the approver is warned. */
export type LeaveHeadcountLimitAction = z.infer<
	typeof leaveHeadcountLimitActionSchema
>;

export const limitAppliesToSchema = z.object({
	kind: z
		.enum(["WHOLE_COMPANY", "BRANCHES", "DEPARTMENTS", "JOB_TITLES", "UNKNOWN"])
		.catch("UNKNOWN"),
	/** The names of the units or job titles; none for the whole company. */
	names: z.array(z.string()),
});

/** Who a limit applies to, by name only. */
export type LimitAppliesTo = z.infer<typeof limitAppliesToSchema>;

/**
 * A limit as one sentence. Job titles are named in it, as the company wrote
 * them: "Bell Attendant: at most 2 on leave on the same day." Any other
 * limit counts people ("At most 2 people on leave on the same day."), and
 * the screen shows where it applies beside it.
 */
export const limitSentence = (
	{
		maxPeopleOnLeave,
		appliesTo,
	}: { maxPeopleOnLeave: number; appliesTo: LimitAppliesTo },
	t: TFunction
): string => {
	const key = "leave.headcountLimit.sentence";
	if (appliesTo.kind === "JOB_TITLES" && appliesTo.names.length > 0)
		return t(
			maxPeopleOnLeave === 0 ? `${key}.noJobTitles` : `${key}.jobTitles`,
			{
				names: appliesTo.names.join(", "),
				count: maxPeopleOnLeave,
			}
		);
	return maxPeopleOnLeave === 0
		? t(`${key}.noPeople`)
		: t(`${key}.people`, { count: maxPeopleOnLeave });
};
