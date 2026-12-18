import type { ReactElement } from "react";
import { I18nextProvider } from "react-i18next";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { authTestI18n } from "@/features/auth/testingI18n";
import type {
	CompanyProfile,
	CompanyProfileBody,
} from "@/features/settings/api";
import { CompanyProfileForm } from "@/features/settings/CompanyProfileForm";

const meta = {
	title: "Features/Settings/CompanyProfileForm",
	component: CompanyProfileForm,
	decorators: [
		(Story): ReactElement => (
			<I18nextProvider i18n={authTestI18n}>
				<Story />
			</I18nextProvider>
		),
	],
	parameters: { layout: "padded" },
	args: {
		className: "max-w-3xl",
		defaultValues: {
			country: "SG",
			industry: "HOSPITALITY",
			businessType: "HOTEL",
		},
		canEdit: true,
		onSave: (body: CompanyProfileBody): Promise<CompanyProfile> =>
			Promise.resolve({ companyId: "c-1", ...body }),
	},
} satisfies Meta<typeof CompanyProfileForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A new company: the country it started with, nothing else chosen yet. */
export const NothingChosen: Story = {
	args: {
		defaultValues: { country: "SG", industry: null, businessType: null },
	},
};

/** An industry without business types: the business type field is not offered. */
export const IndustryWithoutBusinessTypes: Story = {
	args: {
		defaultValues: { country: "SG", industry: "OTHER", businessType: null },
	},
};

/** An industry a newer API added: shown as Not listed, and Save asks for a listed one. */
export const UnknownIndustry: Story = {
	args: {
		defaultValues: { country: "SG", industry: "UNKNOWN", businessType: null },
	},
};

/** Without `company:update`: read-only, with the reason. */
export const ReadOnly: Story = {
	args: { canEdit: false },
};
