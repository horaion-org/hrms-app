/*
 * API shapes several features read: a company member named on a record, a
 * grade as job titles, skills and people name it, and the envelope of a
 * paged list.
 */
import { z } from "zod";

/** A company member as a record names them. */
export const memberRefSchema = z.object({
	membershipId: z.string(),
	displayName: z.string(),
});

/** A company member named on a record that outlives the membership; `displayName` is null once they have left the company. */
export const formerMemberRefSchema = memberRefSchema.extend({
	displayName: z.string().nullable(),
});

/** A grade of the company's ladder as job titles, skills and a person's grades name it. */
export const gradeSummarySchema = z.object({
	gradeId: z.string(),
	code: z.string(),
	name: z.string(),
	/** The place on the ladder, 1 being the lowest. */
	rank: z.number().int(),
});

export type GradeSummary = z.infer<typeof gradeSummarySchema>;

const pageTotalSchema = z.object({
	totalElements: z.number().int().nonnegative(),
});

/** A paged list as the API sends it: one page of `item`s, and how many match in all. */
export const pagedSchema = <T extends z.ZodType>(
	item: T
): z.ZodObject<{
	content: z.ZodArray<T>;
	page: typeof pageTotalSchema;
}> => z.object({ content: z.array(item), page: pageTotalSchema });

/** One page of a list and how many rows match in all. */
export type ListPage<T> = { items: Array<T>; total: number };
