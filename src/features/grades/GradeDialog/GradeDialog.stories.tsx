import { QueryClient } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { gradeFixture } from "@/features/grades/fixtures";
import { GradeDialog } from "@/features/grades/GradeDialog";
import { storyProviders, stubStoryApi } from "@/features/organisation/storyApi";

const client = new QueryClient({
	defaultOptions: { queries: { retry: false } },
});
const meta = {
	title: "Features/Grades/GradeDialog",
	component: GradeDialog,
	args: { companyId: "story-company", onClose: fn() },
	decorators: [storyProviders(client)],
	beforeEach: ({ parameters }): (() => void) =>
		stubStoryApi([], Boolean(parameters["pending"]), client),
} satisfies Meta<typeof GradeDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A new grade goes to the top of the ladder; months in the grade below are optional. */
export const Create: Story = {};

/** Editing a grade also offers its status. */
export const Edit: Story = {
	args: {
		editing: gradeFixture({
			gradeId: "grade-sso",
			code: "SSO",
			name: "Senior Security Officer",
			rank: 2,
			monthsInGradeBelow: 6,
		}),
	},
};
