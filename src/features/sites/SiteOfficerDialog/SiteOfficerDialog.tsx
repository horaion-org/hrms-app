import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import type { FunctionComponent } from "@/common/types";
import { todayDate } from "@/components/forms/Calendar";
import { DatePicker } from "@/components/forms/DatePicker";
import { FormRow, formRowIds } from "@/components/forms/FormRow";
import { RadioCard } from "@/components/forms/RadioCard";
import { Textarea } from "@/components/forms/Textarea";
import type { CompanyMember } from "@/features/organisation/api";
import { CreateFormDialog } from "@/features/organisation/CreateFormDialog";
import { HeadsField } from "@/features/organisation/HeadsField";
import { useCreateFormSubmit } from "@/features/organisation/useCreateFormSubmit";
import {
	SITE_OFFICER_NOTE_MAX_LENGTH,
	type SiteOfficer,
	type SiteOfficerBody,
} from "@/features/sites/api";
import { siteOfficerRefusal } from "@/features/sites/siteRefusal";

export type SiteOfficerDialogProps = {
	companyId: string;
	/** The site's code, for the dialog's description. */
	siteCode: string;
	/** Set to change this person's entry; the person then stays. */
	editing?: SiteOfficer;
	/** Saves the entry; a rejection is explained on the dialog's fields or as its alert. */
	onSubmit: (membershipId: string, body: SiteOfficerBody) => Promise<void>;
	onClose: () => void;
};

/** The statuses an entry can be given, in the order offered. */
const STATUSES = ["APPROVED", "NOT_TO_BE_DEPLOYED"] as const;
const FIELDS = ["membershipId", "note"] as const;
const key = "organisation.sites.officers.dialog";

type SiteOfficerValues = {
	membershipId: string;
	status: (typeof STATUSES)[number];
	decidedOn: string;
	note: string;
};

/**
 * Puts a person on a site's officers list, or changes their entry: approved
 * for the site or not to be deployed there, the day it was decided (today
 * unless another is chosen) and a short confidential note. Mount when
 * opened and unmount when closed so every attempt starts fresh.
 */
export const SiteOfficerDialog = ({
	companyId,
	siteCode,
	editing,
	onSubmit,
	onClose,
}: SiteOfficerDialogProps): FunctionComponent => {
	const { t } = useTranslation();
	const formId = useId();
	const fieldId = (field: string): string => `${formId}-${field}`;
	const [today] = useState(() => todayDate(Date.now()));
	const [person, setPerson] = useState<CompanyMember | null>(null);
	const schema = useMemo(
		() =>
			z.object({
				membershipId: z.string().min(1, t(`${key}.personRequired`)),
				status: z.enum(STATUSES),
				decidedOn: z.string(),
				note: z
					.string()
					.trim()
					.max(SITE_OFFICER_NOTE_MAX_LENGTH, t(`${key}.noteTooLong`)),
			}),
		[t]
	);
	const form = useForm<SiteOfficerValues>({
		resolver: zodResolver(schema),
		defaultValues: {
			membershipId: editing?.membershipId ?? "",
			status:
				editing?.status === "NOT_TO_BE_DEPLOYED"
					? "NOT_TO_BE_DEPLOYED"
					: "APPROVED",
			decidedOn: editing ? (editing.decidedOn ?? "") : today,
			note: editing?.note ?? "",
		},
		mode: "onSubmit",
		reValidateMode: "onChange",
	});
	const {
		register,
		control,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = form;
	const note = useWatch({ control, name: "note" });
	const submit = useCreateFormSubmit(form, FIELDS, onClose);
	const statusLabelId = formRowIds(fieldId("status")).labelId;
	const decidedOnIds = formRowIds(fieldId("decidedOn"));
	const noteError = errors.note?.message;

	return (
		<CreateFormDialog
			alertRef={submit.alertRef}
			cancelLabel={t(`${key}.cancel`)}
			formId={formId}
			message={submit.message}
			submitLabel={t(`${key}.submit`)}
			submitting={isSubmitting}
			title={t(editing ? `${key}.editTitle` : `${key}.title`)}
			description={
				editing
					? t(`${key}.editDescription`, {
							name: editing.displayName,
							code: siteCode,
						})
					: t(`${key}.description`, { code: siteCode })
			}
			onClose={submit.close}
			onSubmit={(event) =>
				handleSubmit(async (values) => {
					await submit.run(
						() =>
							onSubmit(values.membershipId, {
								status: values.status,
								decidedOn: values.decidedOn || null,
								note: values.note.trim() || null,
							}),
						(error) => siteOfficerRefusal(error, t)
					);
				})(event)
			}
		>
			{!editing && (
				<Controller
					control={control}
					name="membershipId"
					render={({ field }) => (
						<HeadsField
							ref={field.ref}
							companyId={companyId}
							disabled={isSubmitting}
							error={errors.membershipId?.message}
							hint={t(`${key}.personHint`)}
							id={fieldId("membershipId")}
							label={t(`${key}.person`)}
							multiple={false}
							placeholder={t(`${key}.personPlaceholder`)}
							value={person}
							onChange={(member) => {
								setPerson(member);
								field.onChange(member?.membershipId ?? "");
							}}
						/>
					)}
				/>
			)}
			<FormRow
				htmlFor={fieldId("status")}
				label={t(`${key}.status`)}
				layout="stacked"
			>
				<Controller
					control={control}
					name="status"
					render={({ field }) => (
						<div
							aria-labelledby={statusLabelId}
							className="grid gap-3 sm:grid-cols-2"
							id={fieldId("status")}
							role="radiogroup"
						>
							{STATUSES.map((status) => (
								<RadioCard
									key={status}
									checked={field.value === status}
									disabled={isSubmitting}
									label={t(`organisation.sites.officers.status.${status}`)}
									name={`${formId}-status`}
									value={status}
									onChange={field.onChange}
								/>
							))}
						</div>
					)}
				/>
			</FormRow>
			<FormRow
				htmlFor={fieldId("decidedOn")}
				label={t(`${key}.decidedOn`)}
				layout="stacked"
			>
				<Controller
					control={control}
					name="decidedOn"
					render={({ field }) => (
						<DatePicker
							clearable
							aria-labelledby={decidedOnIds.labelId}
							disabled={isSubmitting}
							id={fieldId("decidedOn")}
							label={t(`${key}.decidedOn`)}
							mode="single"
							value={field.value || undefined}
							onChange={field.onChange}
						/>
					)}
				/>
			</FormRow>
			<FormRow
				error={noteError}
				htmlFor={fieldId("note")}
				label={t(`${key}.note`)}
				layout="stacked"
				counter={t(`${key}.noteCounter`, {
					count: note.length,
					max: SITE_OFFICER_NOTE_MAX_LENGTH,
				})}
			>
				<Textarea
					aria-invalid={Boolean(noteError)}
					disabled={isSubmitting}
					id={fieldId("note")}
					maxLength={SITE_OFFICER_NOTE_MAX_LENGTH}
					rows={2}
					status={noteError ? "error" : undefined}
					aria-describedby={
						noteError ? formRowIds(fieldId("note")).errorId : undefined
					}
					{...register("note")}
				/>
			</FormRow>
		</CreateFormDialog>
	);
};
