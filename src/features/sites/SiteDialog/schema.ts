import type { TFunction } from "i18next";
import { z } from "zod";
import {
	UNIT_NAME_PATTERN,
	unitNameSchema,
} from "@/features/organisation/createSchemas";
import {
	NAME_LIMITS,
	NAME_MIN_LENGTH,
} from "@/features/organisation/nameSchema";
import {
	SITE_CODE_MAX_LENGTH,
	type SaveSiteBody,
	type Site,
} from "@/features/sites/api";

const key = "organisation.sites.dialog";

/** The longest texts the API keeps for a site. */
export const SITE_TEXT_LIMITS = {
	clientName: 120,
	address: 300,
	siteType: 40,
	clientContactName: 120,
	requirements: 500,
} as const;

/** The most contracted hours a month the API takes. */
export const CONTRACTED_HOURS_MAX = 100_000;

/** The statuses a site can be given here. */
export const SITE_STATUSES = ["ACTIVE", "INACTIVE"] as const;

const optionalText = (max: number, message: string): z.ZodString =>
	z.string().trim().max(max, message);

/** The site form as typed: every field as text; empty optional fields mean none. */
export type SiteValues = {
	/** Chosen on create only; a site never moves Branch. */
	branchId: string;
	code: string;
	name: string;
	clientName: string;
	address: string;
	siteType: string;
	contractStart: string;
	contractEnd: string;
	contractedHoursPerMonth: string;
	clientContactName: string;
	/** The supervisor's membership id; empty for none. */
	supervisorId: string;
	requirements: string;
	approvedOfficersOnly: boolean;
	status: (typeof SITE_STATUSES)[number];
};

/** Mirrors the API's rules for a site; whether the code is free stays the API's decision. */
export const siteSchema = (t: TFunction): z.ZodType<SiteValues, SiteValues> =>
	z
		.object({
			branchId: z.string().min(1, t(`${key}.branchRequired`)),
			code: z
				.string()
				.trim()
				.min(1, t(`${key}.codeRequired`))
				.min(NAME_MIN_LENGTH, t(`${key}.codeLength`))
				.max(SITE_CODE_MAX_LENGTH, t(`${key}.codeLength`))
				.regex(UNIT_NAME_PATTERN, t(`${key}.codeCharacters`)),
			name: unitNameSchema({
				required: t(`${key}.nameRequired`),
				length: t(`${key}.nameLength`, NAME_LIMITS),
				characters: t(`${key}.nameCharacters`),
			}),
			clientName: optionalText(
				SITE_TEXT_LIMITS.clientName,
				t(`${key}.textTooLong`)
			).min(1, t(`${key}.required`)),
			address: optionalText(
				SITE_TEXT_LIMITS.address,
				t(`${key}.textTooLong`)
			).min(1, t(`${key}.required`)),
			siteType: optionalText(
				SITE_TEXT_LIMITS.siteType,
				t(`${key}.textTooLong`)
			),
			contractStart: z.string(),
			contractEnd: z.string(),
			// Typed as text; empty means none.
			contractedHoursPerMonth: z
				.string()
				.trim()
				.refine(
					(value) => {
						if (value === "") return true;
						const hours = Number(value);
						return (
							Number.isInteger(hours) &&
							hours >= 0 &&
							hours <= CONTRACTED_HOURS_MAX
						);
					},
					t(`${key}.hoursRange`)
				),
			clientContactName: optionalText(
				SITE_TEXT_LIMITS.clientContactName,
				t(`${key}.textTooLong`)
			),
			supervisorId: z.string(),
			requirements: optionalText(
				SITE_TEXT_LIMITS.requirements,
				t(`${key}.textTooLong`)
			),
			approvedOfficersOnly: z.boolean(),
			status: z.enum(SITE_STATUSES),
		})
		.refine(
			(values) =>
				values.contractStart === "" ||
				values.contractEnd === "" ||
				values.contractEnd >= values.contractStart,
			{ path: ["contractEnd"], message: t(`${key}.endBeforeStart`) }
		);

/** Where the form starts: the site being edited, or an empty active one in `branchId`. */
export const initialSiteValues = (
	editing: Site | undefined,
	branchId: string
): SiteValues => ({
	branchId: editing?.branchId ?? branchId,
	code: editing?.code ?? "",
	name: editing?.name ?? "",
	clientName: editing?.clientName ?? "",
	address: editing?.address ?? "",
	siteType: editing?.siteType ?? "",
	contractStart: editing?.contractStart ?? "",
	contractEnd: editing?.contractEnd ?? "",
	contractedHoursPerMonth:
		editing?.contractedHoursPerMonth == null
			? ""
			: String(editing.contractedHoursPerMonth),
	clientContactName: editing?.clientContactName ?? "",
	supervisorId: editing?.siteSupervisorMembershipId ?? "",
	requirements: editing?.requirements ?? "",
	approvedOfficersOnly: editing?.approvedOfficersOnly ?? false,
	status: editing?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
});

const orNull = (value: string): string | null => value.trim() || null;

/** What the form sends: empty optional fields as none. */
export const siteBodyOf = (values: SiteValues): SaveSiteBody => ({
	code: values.code,
	name: values.name,
	clientName: values.clientName,
	address: values.address,
	siteType: orNull(values.siteType),
	contractStart: orNull(values.contractStart),
	contractEnd: orNull(values.contractEnd),
	contractedHoursPerMonth:
		values.contractedHoursPerMonth === ""
			? null
			: Number(values.contractedHoursPerMonth),
	clientContactName: orNull(values.clientContactName),
	siteSupervisorMembershipId: orNull(values.supervisorId),
	requirements: orNull(values.requirements),
	approvedOfficersOnly: values.approvedOfficersOnly,
});
