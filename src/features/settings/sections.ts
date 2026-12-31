import { z } from "zod";

/**
 * Settings' navigation: its groups, each with its sections, in the order the
 * list shows them. Sections other than General, Notifications and Plan and
 * billing are offered only to people who may use them (`settingsAccess.ts`).
 */
export const SETTINGS_GROUPS = [
	{ group: "workspace", sections: ["general", "profile", "notifications"] },
	{
		group: "rostering",
		sections: ["employment", "scheduling", "roster-approvals"],
	},
	{
		group: "leave",
		sections: [
			"leave-types",
			"leave-durations",
			"leave-approvals",
			"leave-headcount-limits",
		],
	},
	{ group: "accessAndData", sections: ["access", "data"] },
	{ group: "account", sections: ["plan"] },
] as const;

export type SettingsGroup = (typeof SETTINGS_GROUPS)[number]["group"];

export type SettingsSection =
	(typeof SETTINGS_GROUPS)[number]["sections"][number];

/** Every section, in list order. */
export const SETTINGS_SECTIONS: ReadonlyArray<SettingsSection> =
	SETTINGS_GROUPS.flatMap((entry) => entry.sections);

/**
 * The section in the URL. No section shows the list on a phone and General
 * from `md`. `terms` opens one employment terms in Settings › Employment
 * terms (a deep link from a profile); `rule` opens one work policy rule in
 * Settings › Work policy (a deep link from an advisory).
 */
export type SettingsSearch = {
	section?: SettingsSection;
	terms?: string;
	rule?: string;
};

/** Whether a value is a UUID, the only shape a rule's id in the address takes. */
const isUuid = (value: unknown): value is string =>
	z.uuid().safeParse(value).success;

const isSettingsSection = (value: unknown): value is SettingsSection =>
	(SETTINGS_SECTIONS as ReadonlyArray<unknown>).includes(value);

/** The section an old address names: `leave`, and `approvals` with or without `subject`. */
const sectionOfOldAddress = (
	section: unknown,
	subject: unknown
): SettingsSection | undefined => {
	if (section === "leave") return "leave-types";
	if (section !== "approvals") return undefined;
	return subject === "leave" ? "leave-approvals" : "roster-approvals";
};

/**
 * Reads `?section=` (an unknown section is no section) and, with Employment
 * terms, `terms`; with Work policy, `rule` when it is a UUID. Old addresses
 * keep working: `leave` opens Leave types, `approvals&subject=leave` Leave
 * approvals and any other `approvals` Roster approvals. `rule` is always
 * named, undefined when refused: the root route keeps every raw value of the
 * address, so a key left out here would still reach the page.
 */
export const parseSettingsSearch = (
	search: Record<string, unknown>
): SettingsSearch => {
	const asked = search["section"];
	const section = isSettingsSection(asked)
		? asked
		: sectionOfOldAddress(asked, search["subject"]);
	const linkedRule = search["rule"];
	const rule =
		section === "scheduling" && isUuid(linkedRule) ? linkedRule : undefined;
	if (section === undefined) return { rule };
	const terms = search["terms"];
	if (section === "employment" && typeof terms === "string" && terms !== "")
		return { section, terms, rule };
	return { section, rule };
};

/** Which sections offered only to some people to show. */
export type OptionalSections = Record<
	Exclude<SettingsSection, "general" | "notifications" | "plan">,
	boolean
>;

/** One group of the list, holding only the sections shown. */
export type SettingsNavGroup = {
	group: SettingsGroup;
	sections: Array<SettingsSection>;
};

/** Whether a section is shown: General, Notifications and Plan always, the rest when offered. */
const isShown = (section: SettingsSection, shown: OptionalSections): boolean =>
	section === "general" ||
	section === "notifications" ||
	section === "plan" ||
	shown[section];

/** The groups shown, in order, each with its shown sections; a group with none is left out. */
export const visibleGroups = (
	shown: OptionalSections
): Array<SettingsNavGroup> =>
	SETTINGS_GROUPS.map((entry) => ({
		group: entry.group,
		sections: entry.sections.filter((section) => isShown(section, shown)),
	})).filter((entry) => entry.sections.length > 0);

/** The section whose panel shows: the asked-for one when shown, otherwise General. */
export const selectedSection = (
	groups: ReadonlyArray<SettingsNavGroup>,
	section: SettingsSection | undefined
): SettingsSection =>
	section !== undefined &&
	groups.some((entry) => entry.sections.includes(section))
		? section
		: "general";
