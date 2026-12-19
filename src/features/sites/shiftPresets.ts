import type { Post, Site } from "@/features/sites/api";
import {
	WEEKDAYS,
	type DepartmentShift,
	type ShiftBody,
	type Weekday,
} from "@/features/scheduling/shifts/api";
import { SHIFT_COLOURS } from "@/features/scheduling/shifts/shiftColours";

/*
 * The shift patterns a new post can be given in one go, and the shift save
 * bodies they make. The API validates every shift; these only fill it in.
 */

/** One shift of a preset: its name after the post code, its hours and its days. */
export type ShiftSlot = {
	label: string;
	/** "HH:mm"; an end at or before the start runs past midnight. */
	start: string;
	end: string;
	days: ReadonlyArray<Weekday>;
};

export type PresetKey = "dayNight12" | "threeEight" | "dayOnly" | "custom";

const MONDAY_TO_SATURDAY = WEEKDAYS.filter((day) => day !== "SUN");

/** The presets in the order the post dialog offers them; `custom` is one slot to edit. */
export const PRESETS: Record<PresetKey, ReadonlyArray<ShiftSlot>> = {
	dayNight12: [
		{ label: "Day", start: "07:00", end: "19:00", days: WEEKDAYS },
		{ label: "Night", start: "19:00", end: "07:00", days: WEEKDAYS },
	],
	threeEight: [
		{ label: "Early", start: "07:00", end: "15:00", days: WEEKDAYS },
		{ label: "Late", start: "15:00", end: "23:00", days: WEEKDAYS },
		{ label: "Night", start: "23:00", end: "07:00", days: WEEKDAYS },
	],
	dayOnly: [
		{ label: "Day", start: "08:00", end: "20:00", days: MONDAY_TO_SATURDAY },
	],
	custom: [{ label: "Shift", start: "09:00", end: "17:00", days: WEEKDAYS }],
};

/** The post types the post dialog suggests; any other text may be typed. */
export const POST_TYPE_SUGGESTIONS = ["Static", "Patrol", "Control room"];

/** The suggested and newly typed post types, once each, that contain `query`. */
export const postTypeOptions = (
	created: ReadonlyArray<string>,
	query: string
): Array<string> =>
	[...new Set([...POST_TYPE_SUGGESTIONS, ...created])].filter((type) =>
		type.toLowerCase().includes(query.trim().toLowerCase())
	);

/** A post shift's colour by the post's type; any other type takes the picker's first colour. */
const COLOUR_BY_POST_TYPE: Record<string, string> = {
	static: SHIFT_COLOURS[12].value,
	patrol: SHIFT_COLOURS[8].value,
	"control room": SHIFT_COLOURS[14].value,
};

export const postShiftColour = (postType: string): string =>
	COLOUR_BY_POST_TYPE[postType.trim().toLowerCase()] ?? SHIFT_COLOURS[0].value;

/**
 * The save bodies for a post's shifts, one per slot in order: named
 * "{post code} {slot}", grouped under the site's code, and linked to the post.
 */
export const postShiftBodies = (
	post: Pick<Post, "postId" | "code" | "postType">,
	site: Pick<Site, "code">,
	slots: ReadonlyArray<ShiftSlot>,
	eligibleJobTitleIds: ReadonlyArray<string>
): Array<ShiftBody> =>
	slots.map((slot) => ({
		name: `${post.code} ${slot.label}`,
		group: site.code,
		colour: postShiftColour(post.postType),
		startTime: slot.start,
		endTime: slot.end,
		days: [...slot.days],
		jobTitleIds: [...eligibleJobTitleIds],
		unpaidBreakMinutes: 0,
		carriesOvertime: false,
		postId: post.postId,
	}));

/** A post shift's save body as it is, open to `jobTitleIds` instead of its own. */
export const retitledShiftBody = (
	shift: DepartmentShift,
	jobTitleIds: ReadonlyArray<string>
): ShiftBody => ({
	name: shift.name,
	group: shift.group,
	colour: shift.colour,
	startTime: shift.startTime,
	endTime: shift.endTime,
	days: shift.days,
	jobTitleIds: [...jobTitleIds],
	unpaidBreakMinutes: shift.unpaidBreakMinutes,
	carriesOvertime: shift.carriesOvertime,
	postId: shift.postId,
});
