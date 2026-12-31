import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactElement } from "react";
import "@/common/i18n";
import type { FunctionComponent } from "@/common/types";
import {
	UnitReachField,
	type UnitReachFieldProps,
} from "@/features/workspace/UnitReachField";
import type {
	UnitReachChoices,
	UnitReachValue,
} from "@/features/workspace/unitReach";

/** Orchard with Kitchen and Bar, and Marina with Kitchen: two Departments share a name across Branches. */
const CHOICES: UnitReachChoices = {
	branches: [
		{ branchId: "b-2", name: "Marina", country: "SG", status: "ACTIVE" },
		{ branchId: "b-1", name: "Orchard", country: "SG", status: "ACTIVE" },
	],
	departments: [
		{
			departmentId: "d-3",
			name: "Kitchen",
			branchId: "b-2",
			branchName: "Marina",
			country: "SG",
			status: "ACTIVE",
		},
		{
			departmentId: "d-2",
			name: "Bar",
			branchId: "b-1",
			branchName: "Orchard",
			country: "SG",
			status: "ACTIVE",
		},
		{
			departmentId: "d-1",
			name: "Kitchen",
			branchId: "b-1",
			branchName: "Orchard",
			country: "SG",
			status: "ACTIVE",
		},
	],
};

type UnitReachFieldInFormProps = Omit<
	UnitReachFieldProps,
	"value" | "onChange" | "idPrefix"
> & {
	/** What the field starts with. */
	initial: UnitReachValue;
};

/** The field holding its own value, as the dialog's form does. */
const UnitReachFieldInForm = ({
	initial,
	...props
}: UnitReachFieldInFormProps): FunctionComponent => {
	const [value, setValue] = useState(initial);
	return (
		<div className="flex max-w-140 flex-col gap-4">
			<UnitReachField
				{...props}
				idPrefix="story"
				value={value}
				onChange={setValue}
			/>
		</div>
	);
};

/** The field with one more choice, both held here as the dialog's form does. */
const WithOneMoreChoiceInForm = ({
	initial,
	...props
}: UnitReachFieldInFormProps): FunctionComponent => {
	const [checked, setChecked] = useState(true);
	const [value, setValue] = useState(initial);
	return (
		<div className="flex max-w-140 flex-col gap-4">
			<UnitReachField
				{...props}
				idPrefix="story"
				value={value}
				extraChoice={{
					label: "Chosen job titles",
					description: "Only the job titles you choose.",
					checked,
					onChoose: () => {
						setChecked(true);
					},
					control: <p>Cook, Bartender</p>,
				}}
				onChange={(next) => {
					setChecked(false);
					setValue(next);
				}}
			/>
		</div>
	);
};

const meta = {
	title: "Features/Workspace/UnitReachField",
	component: UnitReachFieldInForm,
	args: {
		choices: CHOICES,
		disabled: false,
		initial: { appliesTo: "COMPANY", branchIds: [], departmentIds: [] },
	},
} satisfies Meta<typeof UnitReachFieldInForm>;

export default meta;

type Story = StoryObj<typeof meta>;

/** The whole company: no units to choose. */
export const WholeCompany: Story = {};

/** One chosen Branch. */
export const ChosenBranches: Story = {
	args: {
		initial: { appliesTo: "BRANCHES", branchIds: ["b-1"], departmentIds: [] },
	},
};

/** Two chosen Departments of Orchard. */
export const ChosenDepartments: Story = {
	args: {
		initial: {
			appliesTo: "DEPARTMENTS",
			branchIds: [],
			departmentIds: ["d-1", "d-2"],
		},
	},
};

/** Chosen Departments with none picked yet: the dialog's refusal shows under the select. */
export const NoDepartmentChosen: Story = {
	args: {
		initial: { appliesTo: "DEPARTMENTS", branchIds: [], departmentIds: [] },
		error: "Choose at least one department.",
	},
};

/** A department admin's choice: only Chosen departments, with their own Department. */
export const DepartmentsOnly: Story = {
	args: {
		reaches: ["DEPARTMENTS"],
		choices: { branches: [], departments: CHOICES.departments.slice(2) },
		initial: {
			appliesTo: "DEPARTMENTS",
			branchIds: [],
			departmentIds: ["d-1"],
		},
	},
};

/** One more choice after the units, checked: its own control shows in their place. */
export const WithOneMoreChoice: Story = {
	render: (args): ReactElement => <WithOneMoreChoiceInForm {...args} />,
};
