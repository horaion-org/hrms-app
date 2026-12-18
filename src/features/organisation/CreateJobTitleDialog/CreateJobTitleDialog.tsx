import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useMemo } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import type { GradeSummary } from "@/common/schemas";
import type { FunctionComponent } from "@/common/types";
import { FormRow, formRowIds } from "@/components/forms/FormRow";
import { Select } from "@/components/forms/Select";
import { Textarea } from "@/components/forms/Textarea";
import {
	JOB_TITLE_DESCRIPTION_MAX_LENGTH,
	type JobTitle,
} from "@/features/organisation/api";
import { placeOf } from "@/features/organisation/assignmentTargets";
import { CreateFormDialog } from "@/features/organisation/CreateFormDialog";
import { refusalFor } from "@/features/organisation/CreateJobTitleDialog/refusalFor";
import {
	createJobTitleSchema,
	type CreateJobTitleValues,
} from "@/features/organisation/CreateJobTitleDialog/schema";
import { UnitNameField } from "@/features/organisation/UnitNameField";
import { useUpdateJobTitle } from "@/features/organisation/useChangeListRow";
import { useCreateFormSubmit } from "@/features/organisation/useCreateFormSubmit";
import { useCreateJobTitle } from "@/features/organisation/useCreateInOrganisation";
import { workspaceQuery } from "@/features/workspace/api";
import { DepartmentSelector } from "@/features/workspace/DepartmentSelector";
import { retry } from "@/features/workspace/retry";
import { departmentChoices } from "@/features/workspace/unitChoices";
import {
	NAME_LIMITS,
	NAME_MAX_LENGTH,
} from "@/features/organisation/nameSchema";

export type CreateJobTitleDialogProps = {
	companyId: string;
	/** Set to edit an existing Job title; its Department is shown but can't change. */
	editing?: JobTitle;
	/** The active grades of the ladder, lowest first, the Grade field offers besides None. */
	grades: ReadonlyArray<GradeSummary>;
	onClose: () => void;
};

const FIELDS = ["departmentId", "name", "description", "gradeId"] as const;

/** The grades offered: the active ladder, and the grade the title holds even if it was retired since. */
const offeredGrades = (
	grades: ReadonlyArray<GradeSummary>,
	held: GradeSummary | null | undefined
): ReadonlyArray<GradeSummary> =>
	held && !grades.some((grade) => grade.gradeId === held.gradeId)
		? [...grades, held]
		: grades;
const CREATE_KEYS = ["job_title:create"] as const;

/**
 * Creates a Job title in one Department, or edits its name, description and
 * grade. Mount when opened and unmount when closed so every attempt starts
 * fresh.
 */
export const CreateJobTitleDialog = ({
	companyId,
	editing,
	grades,
	onClose,
}: CreateJobTitleDialogProps): FunctionComponent => {
	const { t } = useTranslation();
	const client = useQueryClient();
	const key = "organisation.jobTitles.createDialog";
	const formId = useId();
	const departmentId = `${formId}-department`;
	const departmentIds = formRowIds(departmentId);
	const descriptionId = `${formId}-description`;
	const descriptionIds = formRowIds(descriptionId);
	const gradeFieldId = `${formId}-grade`;
	const gradeIds = formRowIds(gradeFieldId);
	const offered = offeredGrades(grades, editing?.grade);
	const schema = useMemo(() => createJobTitleSchema(t), [t]);
	const form = useForm<CreateJobTitleValues>({
		resolver: zodResolver(schema),
		defaultValues: {
			departmentId: editing?.departmentId ?? "",
			name: editing?.name ?? "",
			description: editing?.description ?? "",
			gradeId: editing?.grade?.gradeId ?? "",
		},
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
	const name = useWatch({ control, name: "name" });
	const description = useWatch({ control, name: "description" });
	const { data: workspace } = useQuery({ ...workspaceQuery, retry });
	const create = useCreateJobTitle(companyId);
	const update = useUpdateJobTitle(companyId);
	const submit = useCreateFormSubmit(form, FIELDS, onClose);
	// Only departments where the person may create job titles are offered; when editing, just the title's own.
	const choices =
		workspace && !editing
			? departmentChoices(workspace, companyId, CREATE_KEYS)
			: [];
	const onlyDepartment =
		choices.length === 1 ? choices[0]?.departmentId : undefined;
	useEffect(() => {
		// One department leaves nothing to choose.
		if (onlyDepartment && !getValues("departmentId"))
			setValue("departmentId", onlyDepartment);
	}, [onlyDepartment, getValues, setValue]);
	const departmentError = errors.departmentId?.message;
	const descriptionError = errors.description?.message;
	return (
		<CreateFormDialog
			alertRef={submit.alertRef}
			cancelLabel={t(`${key}.cancel`)}
			formId={formId}
			message={submit.message}
			submitDisabled={!name.trim()}
			submitLabel={t(editing ? `${key}.editSubmit` : `${key}.submit`)}
			submitting={isSubmitting}
			title={t(editing ? `${key}.editTitle` : `${key}.title`)}
			description={
				editing
					? t(`${key}.editDescription`, { department: placeOf(editing, t) })
					: t(`${key}.description`)
			}
			onClose={submit.close}
			onSubmit={(event) =>
				handleSubmit(async (values) => {
					const grade =
						offered.find((offer) => offer.gradeId === values.gradeId) ?? null;
					const refusal = await submit.run(
						() => {
							if (editing)
								return update.mutateAsync({
									...editing,
									name: values.name,
									description: values.description,
									grade,
								});
							const department = choices.find(
								(choice) => choice.departmentId === values.departmentId
							);
							return create.mutateAsync({
								branchId: department?.branchId ?? "",
								departmentId: values.departmentId,
								body: {
									name: values.name,
									description: values.description,
									gradeId: grade?.gradeId ?? null,
								},
							});
						},
						(error) => refusalFor(error, values.name, editing !== undefined, t)
					);
					if (refusal?.fields.departmentId)
						void client.invalidateQueries({
							queryKey: workspaceQuery.queryKey,
						});
				})(event)
			}
		>
			<FormRow
				required
				error={departmentError}
				htmlFor={departmentId}
				label={t(`${key}.department`)}
				layout="stacked"
				hint={
					editing
						? undefined
						: workspace && choices.length === 0
							? t(`${key}.departmentsEmpty`)
							: t(`${key}.departmentHint`)
				}
			>
				<Controller
					control={control}
					name="departmentId"
					render={({ field }) => {
						const shared = {
							ref: field.ref,
							"aria-invalid": Boolean(departmentError),
							"aria-labelledby": departmentIds.labelId,
							"aria-describedby": departmentError
								? departmentIds.errorId
								: departmentIds.hintId,
							className: "w-full",
							name: field.name,
							placeholder: t(`${key}.departmentPlaceholder`),
							status: departmentError ? ("error" as const) : undefined,
							value: field.value,
						};
						// A title stays in its own Department, which is shown, not chosen.
						return editing ? (
							<Select
								{...shared}
								disabled
								options={[
									{ value: editing.departmentId, label: placeOf(editing, t) },
								]}
							/>
						) : (
							<DepartmentSelector
								{...shared}
								activeOnly
								companyId={companyId}
								disabled={isSubmitting}
								keys={CREATE_KEYS}
								onChange={field.onChange}
							/>
						);
					}}
				/>
			</FormRow>
			<UnitNameField
				autoFocus
				disabled={isSubmitting}
				error={errors.name?.message}
				hint={t(`${key}.nameHint`, NAME_LIMITS)}
				id={`${formId}-name`}
				label={t(`${key}.name`)}
				placeholder={t(`${key}.namePlaceholder`)}
				registration={register("name")}
				counter={t(`${key}.nameCounter`, {
					count: name.length,
					max: NAME_MAX_LENGTH,
				})}
			/>
			<FormRow
				counter={t(`${key}.descriptionCounter`, { count: description.length })}
				error={descriptionError}
				htmlFor={descriptionId}
				label={t(`${key}.descriptionLabel`)}
				layout="stacked"
			>
				<Textarea
					aria-describedby={descriptionError && descriptionIds.errorId}
					aria-invalid={Boolean(descriptionError)}
					disabled={isSubmitting}
					id={descriptionId}
					maxLength={JOB_TITLE_DESCRIPTION_MAX_LENGTH}
					placeholder={t(`${key}.descriptionPlaceholder`)}
					rows={3}
					status={descriptionError ? "error" : undefined}
					{...register("description")}
				/>
			</FormRow>
			<FormRow
				error={errors.gradeId?.message}
				htmlFor={gradeFieldId}
				label={t(`${key}.grade`)}
				layout="stacked"
			>
				<Controller
					control={control}
					name="gradeId"
					render={({ field }) => (
						<Select
							ref={field.ref}
							aria-describedby={errors.gradeId ? gradeIds.errorId : undefined}
							aria-invalid={Boolean(errors.gradeId)}
							aria-labelledby={gradeIds.labelId}
							className="w-full"
							disabled={isSubmitting}
							name={field.name}
							status={errors.gradeId ? "error" : undefined}
							value={field.value}
							options={[
								{ value: "", label: t(`${key}.noGrade`) },
								...offered.map((grade) => ({
									value: grade.gradeId,
									label: `${grade.code} · ${grade.name}`,
								})),
							]}
							onChange={field.onChange}
						/>
					)}
				/>
			</FormRow>
		</CreateFormDialog>
	);
};
