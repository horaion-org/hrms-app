import type { Meta, StoryObj } from "@storybook/react-vite";
import { withMemoryRouter } from "@/components/utils/MemoryRouterHarness";
import { AdvisoryRuleChip } from "@/features/advisories/AdvisoryRuleChip";
import { WORK_POLICY_RULE } from "@/features/advisories/fixtures";
import "@/common/i18n";

const meta = {
	title: "Features/Advisories/AdvisoryRuleChip",
	component: AdvisoryRuleChip,
	decorators: [withMemoryRouter],
	parameters: { layout: "padded" },
	args: { rule: WORK_POLICY_RULE },
} satisfies Meta<typeof AdvisoryRuleChip>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A work policy rule that differs from the regulation. */
export const WorkPolicyDiffers: Story = {};

/** A shift of a department, related to the regulation. */
export const ShiftRelated: Story = {
	args: {
		rule: {
			...WORK_POLICY_RULE,
			kind: "SHIFT",
			name: "Morning",
			level: null,
			departmentId: "d-1",
			departmentName: "Kitchen",
			branchId: "b-1",
			relation: "RELATED",
		},
	},
};

/** A rule that was deleted since the check: no link. */
export const NoLongerExists: Story = {
	args: { rule: { ...WORK_POLICY_RULE, name: null, relation: "MATCHES" } },
};
