import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useMemo, useState, type ComponentPropsWithRef } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { countryCodes, countryName } from "@/common/countries";
import { joinClassNames } from "@/common/joinClassNames";
import type { FunctionComponent } from "@/common/types";
import { Combobox } from "@/components/forms/Combobox";
import { FormRow, formRowIds } from "@/components/forms/FormRow";
import { Select } from "@/components/forms/Select";
import { Button } from "@/components/ui/Button";
import { CrossIcon, SaveIcon } from "@/components/ui/Icon";
import type {
	CompanyProfile,
	CompanyProfileBody,
} from "@/features/settings/api";
import {
	businessTypesOf,
	INDUSTRIES,
} from "@/features/settings/companyProfile";
import { companyProfileRefusal } from "@/features/settings/companyProfileRefusal";
import {
	companyProfileSchema,
	toProfileBody,
	type CompanyProfileValues,
} from "@/features/settings/CompanyProfileForm/schema";

export type CompanyProfileFormProps = Omit<
	ComponentPropsWithRef<"form">,
	"children" | "defaultValue" | "onSubmit" | "onReset"
> & {
	/** The profile as read; Cancel returns the form to it. */
	defaultValues: CompanyProfileValues;
	/** Whether the person may change the profile (`company:update` at the company). */
	canEdit: boolean;
	/** Saves the whole profile; resolves to the profile as saved. */
	onSave: (body: CompanyProfileBody) => Promise<CompanyProfile>;
};

/**
 * Settings › Company profile: the country, industry and business type that
 * decide which regulations the company's advisories compare with. Choosing
 * another industry clears the business type, which is offered only for an
 * industry that has some. Without permission to change it, the profile is
 * shown read-only with the reason instead of Save and Cancel.
 */
export const CompanyProfileForm = ({
	defaultValues,
	canEdit,
	onSave,
	className,
	...rest
}: CompanyProfileFormProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	const schema = useMemo(() => companyProfileSchema(t), [t]);
	const {
		control,
		reset,
		setError,
		setValue,
		handleSubmit,
		formState: { errors, isDirty, isSubmitting },
	} = useForm<CompanyProfileValues>({
		resolver: zodResolver(schema),
		defaultValues,
		mode: "onTouched",
	});
	const [alert, setAlert] = useState<string | undefined>();
	const [countryQuery, setCountryQuery] = useState("");
	const idPrefix = useId();
	const fieldId = (name: keyof CompanyProfileValues): string =>
		`${idPrefix}-${name}`;
	const industry = useWatch({ control, name: "industry" });
	const businessType = useWatch({ control, name: "businessType" });
	const locked = !canEdit || isSubmitting;
	const countries = useMemo(
		() =>
			countryCodes
				.map((code) => ({ code, name: countryName(code, i18n.language) }))
				.sort((a, b) => a.name.localeCompare(b.name, i18n.language)),
		[i18n.language]
	);
	const businessTypes =
		industry === null || industry === "UNKNOWN"
			? []
			: businessTypesOf(industry);
	// A value this build does not list stays visible, disabled, until a listed one replaces it.
	const notListed = {
		value: "UNKNOWN",
		label: t("settings.profile.notListed"),
		disabled: true,
	};
	const industryOptions = [
		...(industry === "UNKNOWN" ? [notListed] : []),
		...INDUSTRIES.map((code) => ({
			value: code,
			label: t(`settings.profile.industries.${code}`),
		})),
	];
	const businessTypeOptions = [
		...(businessType === "UNKNOWN" ? [notListed] : []),
		...businessTypes.map((code) => ({
			value: code,
			label: t(`settings.profile.businessTypes.${code}`),
		})),
	];

	const save = async (values: CompanyProfileValues): Promise<void> => {
		setAlert(undefined);
		try {
			const saved = await onSave(toProfileBody(values));
			reset({
				country: saved.country,
				industry: saved.industry,
				businessType: saved.businessType,
			});
		} catch (error) {
			const refusal = companyProfileRefusal(error, t);
			if (refusal.country)
				setError("country", { type: "server", message: refusal.country });
			setAlert(refusal.message);
		}
	};

	return (
		<form
			noValidate
			className={joinClassNames("flex flex-col", className)}
			onSubmit={(event) => {
				void handleSubmit(save)(event);
			}}
			{...rest}
		>
			<div className="flex flex-col gap-7">
				<FormRow
					error={errors.country?.message}
					htmlFor={fieldId("country")}
					label={t("settings.profile.country")}
				>
					<Controller
						control={control}
						name="country"
						render={({ field }) => (
							<Combobox
								ref={field.ref}
								virtual
								aria-invalid={Boolean(errors.country)}
								aria-label={t("settings.profile.country")}
								className="w-full"
								disabled={locked}
								emptyText={t("settings.profile.countryEmpty")}
								getKey={(option) => option.code}
								getLabel={(option) => option.name}
								id={fieldId("country")}
								multiple={false}
								placeholder={t("settings.profile.notChosen")}
								query={countryQuery}
								searchPlaceholder={t("settings.profile.countrySearch")}
								status={errors.country ? "error" : undefined}
								aria-describedby={
									errors.country
										? formRowIds(fieldId("country")).errorId
										: undefined
								}
								options={countries.filter((option) =>
									option.name
										.toLocaleLowerCase(i18n.language)
										.includes(
											countryQuery.trim().toLocaleLowerCase(i18n.language)
										)
								)}
								value={
									countries.find((option) => option.code === field.value) ??
									null
								}
								onQueryChange={setCountryQuery}
								onChange={(option) => {
									field.onChange(option?.code ?? "");
								}}
							/>
						)}
					/>
				</FormRow>
				<FormRow
					error={errors.industry?.message}
					htmlFor={fieldId("industry")}
					label={t("settings.profile.industry")}
				>
					<Controller
						control={control}
						name="industry"
						render={({ field }) => (
							<Select
								ref={field.ref}
								aria-labelledby={formRowIds(fieldId("industry")).labelId}
								className="w-full"
								disabled={locked}
								name={field.name}
								options={industryOptions}
								placeholder={t("settings.profile.notChosen")}
								status={errors.industry ? "error" : undefined}
								value={field.value ?? ""}
								onChange={(chosen) => {
									if (chosen === field.value) return;
									field.onChange(chosen);
									// A business type belongs to one industry, so another industry clears it.
									setValue("businessType", null, { shouldDirty: true });
								}}
							/>
						)}
					/>
				</FormRow>
				{(businessTypes.length > 0 || businessType !== null) && (
					<FormRow
						error={errors.businessType?.message}
						htmlFor={fieldId("businessType")}
						label={t("settings.profile.businessType")}
					>
						<Controller
							control={control}
							name="businessType"
							render={({ field }) => (
								<Select
									ref={field.ref}
									aria-labelledby={formRowIds(fieldId("businessType")).labelId}
									className="w-full"
									disabled={locked}
									name={field.name}
									options={businessTypeOptions}
									placeholder={t("settings.profile.notChosen")}
									status={errors.businessType ? "error" : undefined}
									value={field.value ?? ""}
									onChange={field.onChange}
								/>
							)}
						/>
					</FormRow>
				)}
			</div>
			<div className="mt-auto flex flex-col items-end gap-3 pt-8">
				{alert && (
					<p className="text-sm text-error-700" role="alert">
						{alert}
					</p>
				)}
				{canEdit ? (
					<div className="flex flex-wrap justify-end gap-4">
						<Button
							disabled={isSubmitting}
							leadingIcon={<CrossIcon />}
							variant="cancel"
							onClick={() => {
								setAlert(undefined);
								reset();
							}}
						>
							{t("settings.profile.cancel")}
						</Button>
						<Button
							disabled={!isDirty || isSubmitting}
							leadingIcon={<SaveIcon />}
							type="submit"
						>
							{t(
								isSubmitting
									? "settings.profile.saving"
									: "settings.profile.save"
							)}
						</Button>
					</div>
				) : (
					<p className="text-sm text-neutral-700">
						{t("settings.profile.readOnly")}
					</p>
				)}
			</div>
		</form>
	);
};
