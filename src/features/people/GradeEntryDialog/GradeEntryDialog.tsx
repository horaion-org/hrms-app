import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import type { GradeSummary } from "@/common/schemas";
import type { FunctionComponent } from "@/common/types";
import { todayDate, type IsoDate } from "@/components/forms/Calendar";
import { DatePicker } from "@/components/forms/DatePicker";
import { FormRow, formRowIds } from "@/components/forms/FormRow";
import { Select } from "@/components/forms/Select";
import { memberGradeRefusal } from "@/features/grades/gradeRefusal";
import { CreateFormDialog } from "@/features/organisation/CreateFormDialog";
import { useCreateFormSubmit } from "@/features/organisation/useCreateFormSubmit";

export type GradeEntryDialogProps = {
	/** Who the grade is for, for the dialog's description. */
	name: string;
	/** The active grades, lowest rank first, that may be given. */
	grades: ReadonlyArray<GradeSummary>;
	/** Saves the entry; a rejection is explained on the dialog's fields or as its alert. */
	onSubmit: (entry: {
		gradeId: string;
		effectiveFrom: IsoDate;
	}) => Promise<void>;
	onClose: () => void;
};

const FIELDS = ["gradeId", "effectiveFrom"] as const;
const key = "people.grades.dialog";

/**
 * Records that a person holds a grade from a day, today unless another is
 * chosen. A day that already starts one of their grades is refused on the
 * day. Mount when opened and unmount when closed so every attempt starts
 * fresh.
 */
export const GradeEntryDialog = ({
	name,
	grades,
	onSubmit,
	onClose,
}: GradeEntryDialogProps): FunctionComponent => {
	const { t } = useTranslation();
	const formId = useId();
	const gradeId = `${formId}-grade`;
	const gradeIds = formRowIds(gradeId);
	const fromId = `${formId}-from`;
	const fromIds = formRowIds(fromId);
	const [today] = useState(() => todayDate(Date.now()));
	const schema = useMemo(
		() =>
			z.object({
				gradeId: z.string().min(1, t(`${key}.gradeRequired`)),
				effectiveFrom: z.string().min(1, t(`${key}.fromRequired`)),
			}),
		[t]
	);
	const form = useForm<z.infer<typeof schema>>({
		resolver: zodResolver(schema),
		defaultValues: { gradeId: "", effectiveFrom: today },
		mode: "onSubmit",
		reValidateMode: "onChange",
	});
	const {
		control,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = form;
	const submit = useCreateFormSubmit(form, FIELDS, onClose);
	const gradeError = errors.gradeId?.message;
	const fromError = errors.effectiveFrom?.message;
	return (
		<CreateFormDialog
			alertRef={submit.alertRef}
			cancelLabel={t(`${key}.cancel`)}
			description={t(`${key}.description`, { name })}
			formId={formId}
			message={submit.message}
			submitLabel={t(`${key}.submit`)}
			submitting={isSubmitting}
			title={t(`${key}.title`)}
			onClose={submit.close}
			onSubmit={(event) =>
				handleSubmit(async (values) => {
					await submit.run(
						() => onSubmit(values),
						(error) => memberGradeRefusal(error, t)
					);
				})(event)
			}
		>
			<FormRow
				required
				error={gradeError}
				htmlFor={gradeId}
				label={t(`${key}.grade`)}
				layout="stacked"
			>
				<Controller
					control={control}
					name="gradeId"
					render={({ field }) => (
						<Select
							ref={field.ref}
							aria-describedby={gradeError ? gradeIds.errorId : undefined}
							aria-invalid={Boolean(gradeError)}
							aria-labelledby={gradeIds.labelId}
							className="w-full"
							disabled={isSubmitting}
							name={field.name}
							placeholder={t(`${key}.gradePlaceholder`)}
							status={gradeError ? "error" : undefined}
							value={field.value}
							options={grades.map((grade) => ({
								value: grade.gradeId,
								label: `${grade.code} · ${grade.name}`,
							}))}
							onChange={field.onChange}
						/>
					)}
				/>
			</FormRow>
			<FormRow
				required
				error={fromError}
				htmlFor={fromId}
				label={t(`${key}.from`)}
				layout="stacked"
			>
				<Controller
					control={control}
					name="effectiveFrom"
					render={({ field }) => (
						<DatePicker
							ref={field.ref}
							aria-describedby={fromError ? fromIds.errorId : undefined}
							aria-invalid={Boolean(fromError)}
							aria-labelledby={fromIds.labelId}
							className="w-full"
							disabled={isSubmitting}
							id={fromId}
							label={t(`${key}.from`)}
							mode="single"
							name={field.name}
							status={fromError ? "error" : undefined}
							value={field.value}
							onChange={field.onChange}
						/>
					)}
				/>
			</FormRow>
		</CreateFormDialog>
	);
};
