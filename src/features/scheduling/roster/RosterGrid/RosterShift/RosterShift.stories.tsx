import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import type { FunctionComponent } from "@/common/types";
import { RosterShift } from "@/features/scheduling/roster/RosterGrid";
import "@/common/i18n";

const meta = {
	title: "Features/Scheduling/RosterGrid/RosterShift",
	component: RosterShift,
	args: {
		shift: {
			kind: "shift",
			assignmentId: "a-1",
			shiftId: "front-desk-am-copy",
			name: "Front Desk AM",
			group: "Front Desk",
			site: null,
			colour: "#E9A55A",
			start: "09:00",
			end: "15:00",
			unpaidBreakMinutes: 0,
			carriesOvertime: false,
			role: "Front Desk Lead",
		},
		label: "Aisha Rahman, Mon 09:00 – 15:00",
		timeRange: "09:00 – 15:00",
		selected: false,
		onSelect: fn(),
	},
	decorators: [
		(Story): NonNullable<FunctionComponent> => (
			<div className="w-32">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof RosterShift>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Selected: Story = { args: { selected: true } };

/** A site post's shift: the site's code after the shift's name. */
export const AtASite: Story = {
	args: {
		shift: { ...meta.args.shift, name: "MBT-P01 Day", site: "MBT" },
	},
};

/** A day that needs a look: the filled dot in the corner; its words are in the day's panel. */
export const NeedsALook: Story = {
	args: {
		mark: "issue",
		label: "Aisha Rahman, Mon 09:00 – 15:00, needs a look: 1",
	},
};

/** A day changed by hand: the hollow ring in the same corner. */
export const Changed: Story = {
	args: { mark: "changed", label: "Aisha Rahman, Mon 09:00 – 15:00, changed" },
};

/** The role left out, as it repeats the member's job title, and a member's own leave in words. */
export const OwnLeaveRequested: Story = {
	args: {
		showsRole: false,
		status: "Leave requested",
		label: "Aisha Rahman, Mon 09:00 – 15:00, Leave requested",
	},
};

/** Beside an open panel: the time alone, at the height of an Off or Leave tile. */
export const Compact: Story = { args: { compact: true, mark: "issue" } };

/** Stretched into overtime an hour before and two after: a warning pill per side, as v1 showed an applied stretch. */
export const StretchedIntoOvertime: Story = {
	args: {
		shift: {
			...meta.args.shift,
			start: "08:00",
			end: "17:00",
			stretchMinutes: 180,
			stretchTimes: [
				{ start: "08:00", end: "09:00" },
				{ start: "15:00", end: "17:00" },
			],
		},
		timeRange: "08:00 – 17:00",
		status: "Stretched 3 h into overtime",
		label: "Aisha Rahman, Mon 08:00 – 17:00, Stretched 3 h into overtime",
	},
};
