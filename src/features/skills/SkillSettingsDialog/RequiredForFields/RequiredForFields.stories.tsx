import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import "@/common/i18n";
import type { FunctionComponent } from "@/common/types";
import { gradeLadderFixture } from "@/features/grades/fixtures";
import {
	RequiredForFields,
	type RequiredForFieldsProps,
} from "@/features/skills/SkillSettingsDialog/RequiredForFields";
import type { RequirementValue } from "@/features/skills/skillRequirement";

type RequiredForFieldsInFormProps = Omit<
	RequiredForFieldsProps,
	"value" | "onChange" | "idPrefix"
> & {
	/** What the fields start with. */
	initial: RequirementValue;
};

/** The fields holding their own value, as the dialog's form does. */
const RequiredForFieldsInForm = ({
	initial,
	...props
}: RequiredForFieldsInFormProps): FunctionComponent => {
	const [value, setValue] = useState(initial);
	return (
		<div className="flex max-w-140 flex-col gap-4">
			<RequiredForFields
				{...props}
				idPrefix="story"
				value={value}
				onChange={setValue}
			/>
		</div>
	);
};

const meta = {
	title: "Features/Skills/RequiredForFields",
	component: RequiredForFieldsInForm,
	args: {
		grades: gradeLadderFixture(),
		disabled: false,
		initial: { requiredFor: "NOBODY", gradeIds: [], from: "", fromAge: "" },
	},
} satisfies Meta<typeof RequiredForFieldsInForm>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Nobody must hold it: nothing more to say. */
export const Nobody: Story = {};

/** Everyone from 60, from a day. */
export const EveryoneFromAge: Story = {
	args: {
		initial: {
			requiredFor: "EVERYONE",
			gradeIds: [],
			from: "2026-09-01",
			fromAge: "60",
		},
	},
};

/** Chosen grades, with SS and above ticked. */
export const ChosenGrades: Story = {
	args: {
		initial: {
			requiredFor: "GRADES",
			gradeIds: ["grade-ss", "grade-sss", "grade-cso"],
			from: "",
			fromAge: "",
		},
	},
};

/** Chosen grades with none ticked: the dialog's refusal shows under the grades. */
export const NoGradeChosen: Story = {
	args: {
		initial: { requiredFor: "GRADES", gradeIds: [], from: "", fromAge: "" },
		gradesError: "Choose at least one grade.",
	},
};
