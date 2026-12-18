import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useMemo } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { FormRow, formRowIds } from "@/components/forms/FormRow";
import { Input } from "@/components/forms/Input";
import { Select } from "@/components/forms/Select";
import {
	GRADE_CODE_MAX_LENGTH,
	GRADE_MONTHS_MAX,
	type Grade,
} from "@/features/grades/api";
import {
	GRADE_STATUSES,
	gradeBodyOf,
	gradeSchema,
	initialGradeValues,
	type GradeValues,
} from "@/features/grades/GradeDialog/schema";
import { gradeDialogRefusal } from "@/features/grades/gradeRefusal";
import { useCreateGrade, useUpdateGrade } from "@/features/grades/useGrades";
import { CreateFormDialog } from "@/features/organisation/CreateFormDialog";
import {
	NAME_LIMITS,
	NAME_MAX_LENGTH,
} from "@/features/organisation/nameSchema";
import { UnitNameField } from "@/features/organisation/UnitNameField";
import { useCreateFormSubmit } from "@/features/organisation/useCreateFormSubmit";

export type GradeDialogProps = {
	companyId: string;
	/** Set to edit an existing grade; its status is then offered too. */
	editing?: Grade;
	onClose: () => void;
};

const FIELDS = ["code", "name", "monthsInGradeBelow"] as const;
const key = "organisation.grades.dialog";

/**
 * Adds a grade at the top of the company's ladder, or edits one: its code,
 * name and the least months in the grade below, and on edit its status.
 * Its place on the ladder changes from the list, never here. Mount when
 * opened and unmount when closed so every attempt starts fresh.
 */
export const GradeDialog = ({
	companyId,
	editing,
	onClose,
}: GradeDialogProps): FunctionComponent => {
	const { t } = useTranslation();
	const formId = useId();
	const codeId = `${formId}-code`;
	const codeIds = formRowIds(codeId);
	const monthsId = `${formId}-months`;
	const monthsIds = formRowIds(monthsId);
	const statusId = `${formId}-status`;
	const schema = useMemo(() => gradeSchema(t), [t]);
	const form = useForm<GradeValues>({
		resolver: zodResolver(schema),
		defaultValues: initialGradeValues(editing),
		mode: "onSubmit",
		reValidateMode: "onChange",
	});
	const {
		register,
		control,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = form;
	const code = useWatch({ control, name: "code" });
	const name = useWatch({ control, name: "name" });
	const create = useCreateGrade(companyId);
	const update = useUpdateGrade(companyId);
	const submit = useCreateFormSubmit(form, FIELDS, onClose);
	const codeError = errors.code?.message;
	const monthsError = errors.monthsInGradeBelow?.message;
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
					const body = gradeBodyOf(values);
					await submit.run(
						() =>
							editing
								? update.mutateAsync({
										gradeId: editing.gradeId,
										body: { ...body, status: values.status },
									})
								: create.mutateAsync(body),
						(error) =>
							gradeDialogRefusal(error, values.code, editing !== undefined, t)
					);
				})(event)
			}
		>
			<FormRow
				error={codeError}
				hint={t(`${key}.codeHint`)}
				htmlFor={codeId}
				label={t(`${key}.code`)}
				layout="stacked"
			>
				<Input
					autoFocus
					aria-describedby={codeError ? codeIds.errorId : codeIds.hintId}
					aria-invalid={Boolean(codeError)}
					className="w-40"
					disabled={isSubmitting}
					id={codeId}
					maxLength={GRADE_CODE_MAX_LENGTH}
					placeholder={t(`${key}.codePlaceholder`)}
					status={codeError ? "error" : undefined}
					{...register("code")}
				/>
			</FormRow>
			<UnitNameField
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
				error={monthsError}
				hint={t(`${key}.monthsHint`)}
				htmlFor={monthsId}
				label={t(`${key}.months`)}
				layout="stacked"
			>
				<Input
					aria-describedby={monthsError ? monthsIds.errorId : monthsIds.hintId}
					aria-invalid={Boolean(monthsError)}
					className="w-40"
					disabled={isSubmitting}
					id={monthsId}
					inputMode="numeric"
					max={GRADE_MONTHS_MAX}
					min={0}
					status={monthsError ? "error" : undefined}
					type="number"
					{...register("monthsInGradeBelow")}
				/>
			</FormRow>
			{editing && (
				<Controller
					control={control}
					name="status"
					render={({ field }) => (
						<FormRow
							htmlFor={statusId}
							label={t(`${key}.status`)}
							layout="stacked"
						>
							<Select
								aria-labelledby={formRowIds(statusId).labelId}
								className="w-60"
								disabled={isSubmitting}
								name={field.name}
								value={field.value}
								options={GRADE_STATUSES.map((status) => ({
									value: status,
									label: t(`organisation.status.${status}`),
								}))}
								onChange={field.onChange}
							/>
						</FormRow>
					)}
				/>
			)}
		</CreateFormDialog>
	);
};
