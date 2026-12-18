import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { expect, it, vi } from "vitest";
import { ApiProblemError } from "@/common/problem";
import { authTestI18n } from "@/features/auth/testingI18n";
import type {
	CompanyProfile,
	CompanyProfileBody,
} from "@/features/settings/api";
import {
	CompanyProfileForm,
	type CompanyProfileValues,
} from "@/features/settings/CompanyProfileForm";

const HOTEL: CompanyProfileValues = {
	country: "SG",
	industry: "HOSPITALITY",
	businessType: "HOTEL",
};

type Save = (body: CompanyProfileBody) => Promise<CompanyProfile>;

const savedAsSent: Save = (body) =>
	Promise.resolve({ companyId: "c-1", ...body });

const renderForm = ({
	defaultValues = HOTEL,
	canEdit = true,
	onSave = vi.fn<Save>(savedAsSent),
}: {
	defaultValues?: CompanyProfileValues;
	canEdit?: boolean;
	onSave?: Save;
} = {}): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<CompanyProfileForm
				canEdit={canEdit}
				defaultValues={defaultValues}
				onSave={onSave}
			/>
		</I18nextProvider>
	);
};

const problem = (status: number, errorCode: string): ApiProblemError =>
	new ApiProblemError({
		message: "Refused",
		status,
		errorCode,
		fieldErrors: [],
		reason: status === 403 ? "forbidden" : "validation",
	});

const industry = (): HTMLElement =>
	screen.getByRole("button", { name: "Industry" });
const businessType = (): HTMLElement | null =>
	screen.queryByRole("button", { name: "Business type" });
const save = (): HTMLElement =>
	screen.getByRole("button", { name: "Save changes" });

/** Opens a select and picks one of its options, as a person would. */
const choose = async (field: HTMLElement, option: string): Promise<void> => {
	const user = userEvent.setup();
	await user.click(field);
	await user.click(await screen.findByRole("option", { name: option }));
};

it("shows the country, industry and business type as read", () => {
	renderForm();
	expect(screen.getByLabelText("Country")).toHaveTextContent("Singapore");
	expect(industry()).toHaveTextContent("Hospitality");
	expect(businessType()).toHaveTextContent("Hotel");
});

it("clears the business type when another industry is chosen, and offers only that industry's types", async () => {
	const user = userEvent.setup();
	renderForm();

	await choose(industry(), "Retail");
	expect(businessType()).toHaveTextContent("Not chosen");

	await user.click(businessType()!);
	expect(
		await screen.findByRole("option", { name: "Supermarket" })
	).toBeVisible();
	expect(
		screen.queryByRole("option", { name: "Hotel" })
	).not.toBeInTheDocument();
});

it("offers no business type for an industry without any", async () => {
	renderForm();
	await choose(industry(), "Other");
	expect(businessType()).not.toBeInTheDocument();
});

it("enables Save changes only once something changed, and sends the whole profile", async () => {
	const user = userEvent.setup();
	const onSave = vi.fn<Save>(savedAsSent);
	renderForm({ onSave });
	expect(save()).toBeDisabled();

	await choose(industry(), "Retail");
	await choose(businessType()!, "Supermarket");
	await user.click(save());

	expect(onSave).toHaveBeenCalledExactlyOnceWith({
		country: "SG",
		industry: "RETAIL",
		businessType: "SUPERMARKET",
	});
	expect(save()).toBeDisabled();
});

it("returns to the profile as read on Cancel", async () => {
	const user = userEvent.setup();
	renderForm();

	await choose(industry(), "Retail");
	await user.click(screen.getByRole("button", { name: "Cancel" }));

	expect(industry()).toHaveTextContent("Hospitality");
	expect(businessType()).toHaveTextContent("Hotel");
});

it("asks for a listed industry before saving one this version does not list", async () => {
	const user = userEvent.setup();
	const onSave = vi.fn<Save>(savedAsSent);
	renderForm({
		defaultValues: { country: "SG", industry: "UNKNOWN", businessType: null },
		onSave,
	});
	expect(industry()).toHaveTextContent("Not listed");

	await user.click(screen.getByLabelText("Country"));
	await user.type(
		screen.getByRole("combobox", { name: "Search countries" }),
		"malay"
	);
	await user.click(await screen.findByRole("option", { name: "Malaysia" }));
	await user.click(save());

	expect(
		await screen.findByText("Choose an industry from the list.")
	).toBeVisible();
	expect(onSave).not.toHaveBeenCalled();
});

it("explains a business type of another industry under the form", async () => {
	const user = userEvent.setup();
	renderForm({
		onSave: () => Promise.reject(problem(400, "INVALID_COMPANY_PROFILE")),
	});

	await choose(industry(), "Retail");
	await user.click(save());

	expect(await screen.findByRole("alert")).toHaveTextContent(
		"This business type doesn’t belong to the industry, or the country isn’t known. Check them and try again."
	);
});

it("explains a refusal of permission under the form", async () => {
	const user = userEvent.setup();
	renderForm({
		onSave: () => Promise.reject(problem(403, "AUTHORIZATION_DENIED")),
	});

	await choose(industry(), "Retail");
	await user.click(save());

	expect(await screen.findByRole("alert")).toHaveTextContent(
		"You no longer have permission to change the company profile."
	);
});

it("shows the profile read-only, with the reason, without permission to change it", () => {
	renderForm({ canEdit: false });
	expect(industry()).toBeDisabled();
	expect(
		screen.getByText(
			"Only people who can update the company can change the profile."
		)
	).toBeVisible();
	expect(
		screen.queryByRole("button", { name: "Save changes" })
	).not.toBeInTheDocument();
});
