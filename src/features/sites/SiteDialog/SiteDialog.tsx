import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { Checkbox } from "@/components/ui/Checkbox";
import { DatePicker } from "@/components/forms/DatePicker";
import { FormRow, formRowIds } from "@/components/forms/FormRow";
import { Input } from "@/components/forms/Input";
import { Select } from "@/components/forms/Select";
import { Textarea } from "@/components/forms/Textarea";
import type { CompanyMember } from "@/features/organisation/api";
import { CreateFormDialog } from "@/features/organisation/CreateFormDialog";
import { HeadsField } from "@/features/organisation/HeadsField";
import { NAME_MAX_LENGTH } from "@/features/organisation/nameSchema";
import { UnitNameField } from "@/features/organisation/UnitNameField";
import { useCreateFormSubmit } from "@/features/organisation/useCreateFormSubmit";
import { useBranches } from "@/features/organisation/useOrganisationList";
import { SITE_CODE_MAX_LENGTH, type Site } from "@/features/sites/api";
import {
	CONTRACTED_HOURS_MAX,
	SITE_STATUSES,
	SITE_TEXT_LIMITS,
	initialSiteValues,
	siteBodyOf,
	siteSchema,
	type SiteValues,
} from "@/features/sites/SiteDialog/schema";
import { siteDialogRefusal } from "@/features/sites/siteRefusal";
import { useCreateSite, useUpdateSite } from "@/features/sites/useSites";
import { branchScope } from "@/features/workspace/scopes";
import { useAccess } from "@/features/workspace/useAccess";

export type SiteDialogProps = {
	companyId: string;
	/** Set to edit an existing site; its status is then offered and its code and Branch stay. */
	editing?: Site;
	onClose: () => void;
};

const FIELDS = ["code", "name", "clientName", "address"] as const;
const key = "organisation.sites.dialog";
const ACTIVE_BRANCHES = {
	sort: { field: "name", desc: false },
	status: "ACTIVE",
} as const;

type TextField =
	| "siteType"
	| "clientName"
	| "address"
	| "clientContactName"
	| "contractedHoursPerMonth";

/**
 * Adds a client site to a Branch, or edits one: its code (fixed once made),
 * name, client, address, contract and supervisor, and on edit its status.
 * Mount when opened and unmount when closed so every attempt starts fresh.
 */
export const SiteDialog = ({
	companyId,
	editing,
	onClose,
}: SiteDialogProps): FunctionComponent => {
	const { t } = useTranslation();
	const access = useAccess();
	const formId = useId();
	const fieldId = (field: string): string => `${formId}-${field}`;
	const schema = useMemo(() => siteSchema(t), [t]);
	const branches = useBranches(companyId, ACTIVE_BRANCHES, !editing);
	// Only branches where the person may change sites are offered.
	const branchOptions =
		branches.status === "ready"
			? branches.items
					.filter((branch) =>
						access.can("branch:update", branchScope(branch.branchId))
					)
					.map((branch) => ({ value: branch.branchId, label: branch.name }))
			: [];
	const form = useForm<SiteValues>({
		resolver: zodResolver(schema),
		defaultValues: initialSiteValues(editing, ""),
		mode: "onSubmit",
		reValidateMode: "onChange",
	});
	const {
		register,
		control,
		handleSubmit,
		getValues,
		setValue,
		formState: { errors, isSubmitting },
	} = form;
	const onlyBranch =
		!editing && branchOptions.length === 1
			? branchOptions[0]?.value
			: undefined;
	useEffect(() => {
		// One branch leaves nothing to choose.
		if (onlyBranch && !getValues("branchId")) setValue("branchId", onlyBranch);
	}, [onlyBranch, getValues, setValue]);
	const [code, name] = useWatch({ control, name: ["code", "name"] });
	// The API names the supervisor by id only, so an existing one reads as "Current supervisor".
	const [supervisor, setSupervisor] = useState<CompanyMember | null>(
		editing?.siteSupervisorMembershipId
			? {
					membershipId: editing.siteSupervisorMembershipId,
					displayName: t(`${key}.currentSupervisor`),
					status: "ACTIVE",
				}
			: null
	);
	const create = useCreateSite(companyId);
	const update = useUpdateSite(companyId);
	const submit = useCreateFormSubmit(form, FIELDS, onClose);

	const row = (
		field: keyof SiteValues,
		input: ReactNode,
		hint?: string
	): ReactNode => (
		<FormRow
			error={errors[field]?.message}
			hint={hint}
			htmlFor={fieldId(field)}
			label={t(`${key}.${field}`)}
			layout="stacked"
		>
			{input}
		</FormRow>
	);
	const textInput = (
		field: TextField,
		max: number,
		numeric = false
	): ReactNode => {
		const error = errors[field]?.message;
		return row(
			field,
			<Input
				aria-invalid={Boolean(error)}
				disabled={isSubmitting}
				id={fieldId(field)}
				status={error ? "error" : undefined}
				aria-describedby={
					error ? formRowIds(fieldId(field)).errorId : undefined
				}
				{...(numeric
					? { inputMode: "numeric", max, min: 0, type: "number" }
					: { maxLength: max })}
				{...register(field)}
			/>
		);
	};
	const dateField = (field: "contractStart" | "contractEnd"): ReactNode =>
		row(
			field,
			<Controller
				control={control}
				name={field}
				render={({ field: date }) => (
					<DatePicker
						clearable
						aria-labelledby={formRowIds(fieldId(field)).labelId}
						disabled={isSubmitting}
						id={fieldId(field)}
						label={t(`${key}.${field}`)}
						mode="single"
						status={errors[field] ? "error" : undefined}
						value={date.value || undefined}
						onChange={date.onChange}
					/>
				)}
			/>
		);

	return (
		<CreateFormDialog
			alertRef={submit.alertRef}
			cancelLabel={t(`${key}.cancel`)}
			formId={formId}
			message={submit.message}
			submitDisabled={!code.trim() || !name.trim()}
			submitLabel={t(editing ? `${key}.editSubmit` : `${key}.submit`)}
			submitting={isSubmitting}
			title={t(editing ? `${key}.editTitle` : `${key}.title`)}
			description={
				editing
					? t(`${key}.editDescription`, { code: editing.code })
					: t(`${key}.description`)
			}
			onClose={submit.close}
			onSubmit={(event) =>
				handleSubmit(async (values) => {
					const body = siteBodyOf(values);
					await submit.run(
						() =>
							editing
								? update.mutateAsync({
										branchId: editing.branchId,
										siteId: editing.siteId,
										body: { ...body, status: values.status },
									})
								: create.mutateAsync({ branchId: values.branchId, body }),
						(error) =>
							siteDialogRefusal(error, values.code, editing !== undefined, t)
					);
				})(event)
			}
		>
			{!editing &&
				row(
					"branchId",
					<Controller
						control={control}
						name="branchId"
						render={({ field }) => (
							<Select
								aria-labelledby={formRowIds(fieldId("branchId")).labelId}
								disabled={isSubmitting || branchOptions.length === 0}
								name={field.name}
								options={branchOptions}
								placeholder={t(`${key}.branchPlaceholder`)}
								status={errors.branchId ? "error" : undefined}
								value={field.value}
								onChange={field.onChange}
							/>
						)}
					/>
				)}
			{row(
				"code",
				<Input
					aria-invalid={Boolean(errors.code)}
					autoFocus={!editing}
					className="w-40"
					disabled={isSubmitting || editing !== undefined}
					id={fieldId("code")}
					maxLength={SITE_CODE_MAX_LENGTH}
					placeholder={t(`${key}.codePlaceholder`)}
					status={errors.code ? "error" : undefined}
					{...register("code")}
				/>,
				t(editing ? `${key}.codeFixed` : `${key}.codeHint`)
			)}
			<UnitNameField
				autoFocus={editing !== undefined}
				disabled={isSubmitting}
				error={errors.name?.message}
				hint={t(`${key}.nameHint`)}
				id={fieldId("name")}
				label={t(`${key}.name`)}
				placeholder={t(`${key}.namePlaceholder`)}
				registration={register("name")}
				counter={t(`${key}.nameCounter`, {
					count: name.length,
					max: NAME_MAX_LENGTH,
				})}
			/>
			{textInput("clientName", SITE_TEXT_LIMITS.clientName)}
			{textInput("address", SITE_TEXT_LIMITS.address)}
			{textInput("siteType", SITE_TEXT_LIMITS.siteType)}
			{dateField("contractStart")}
			{dateField("contractEnd")}
			{textInput("contractedHoursPerMonth", CONTRACTED_HOURS_MAX, true)}
			{textInput("clientContactName", SITE_TEXT_LIMITS.clientContactName)}
			<Controller
				control={control}
				name="supervisorId"
				render={({ field }) => (
					<HeadsField
						companyId={companyId}
						disabled={isSubmitting}
						hint={t(`${key}.supervisorHint`)}
						id={fieldId("supervisorId")}
						label={t(`${key}.supervisorId`)}
						multiple={false}
						placeholder={t(`${key}.supervisorPlaceholder`)}
						required={false}
						value={supervisor}
						onChange={(member) => {
							setSupervisor(member);
							field.onChange(member?.membershipId ?? "");
						}}
					/>
				)}
			/>
			{row(
				"requirements",
				<Textarea
					disabled={isSubmitting}
					id={fieldId("requirements")}
					maxLength={SITE_TEXT_LIMITS.requirements}
					rows={3}
					status={errors.requirements ? "error" : undefined}
					{...register("requirements")}
				/>
			)}
			<Checkbox
				disabled={isSubmitting}
				label={t(`${key}.approvedOfficersOnly`)}
				{...register("approvedOfficersOnly")}
			/>
			{editing &&
				row(
					"status",
					<Controller
						control={control}
						name="status"
						render={({ field }) => (
							<Select
								aria-labelledby={formRowIds(fieldId("status")).labelId}
								className="w-60"
								disabled={isSubmitting}
								name={field.name}
								value={field.value}
								options={SITE_STATUSES.map((status) => ({
									value: status,
									label: t(`organisation.status.${status}`),
								}))}
								onChange={field.onChange}
							/>
						)}
					/>
				)}
		</CreateFormDialog>
	);
};
