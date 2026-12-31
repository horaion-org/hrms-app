import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useMemo, type ReactElement, type ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { DatePicker } from "@/components/forms/DatePicker";
import { FormRow, formRowIds } from "@/components/forms/FormRow";
import { NumberStepper } from "@/components/forms/NumberStepper";
import { RadioCard } from "@/components/forms/RadioCard";
import { Select } from "@/components/forms/Select";
import { Callout } from "@/components/ui/Callout";
import { Checkbox } from "@/components/ui/Checkbox";
import { ErrorText } from "@/components/ui/ErrorText";
import {
	LEAVE_HEADCOUNT_LIMIT_ACTIONS,
	limitSentence,
} from "@/features/leave/leaveHeadcountLimit";
import type { ManageableReach } from "@/features/leaveDurations/manageableReach";
import {
	MAX_PEOPLE_ON_LEAVE,
	type JobTitleOption,
	type LeaveHeadcountLimit,
	type LeaveHeadcountLimitBody,
	type LeaveTypeChoice,
} from "@/features/leaveHeadcountLimits/api";
import {
	jobTitleOptions,
	offeredJobTitles,
} from "@/features/leaveHeadcountLimits/LeaveHeadcountLimitDialog/jobTitleOptions";
import {
	initialLeaveHeadcountLimitValues,
	LIMIT_PERIODS,
	leaveHeadcountLimitBodyOf,
	leaveHeadcountLimitSchema,
	type LeaveHeadcountLimitValues,
} from "@/features/leaveHeadcountLimits/LeaveHeadcountLimitDialog/schema";
import { saveLimitRefusal } from "@/features/leaveHeadcountLimits/leaveHeadcountLimitRefusal";
import {
	limitAppliesTo,
	limitWhen,
	limitWhere,
} from "@/features/leaveHeadcountLimits/limitWords";
import { CreateFormDialog } from "@/features/organisation/CreateFormDialog";
import { useCreateFormSubmit } from "@/features/organisation/useCreateFormSubmit";
import { reachedUnitsOf } from "@/features/workspace/unitReach";
import { UnitReachField } from "@/features/workspace/UnitReachField";

export type LeaveHeadcountLimitDialogProps = {
	/** Set to edit an existing limit. */
	editing?: LeaveHeadcountLimit;
	/** The reaches and units the person may save (`manageableReach`). */
	reach: ManageableReach;
	/** The active leave types a limit can count. */
	leaveTypeOptions: ReadonlyArray<LeaveTypeChoice>;
	/** The active job titles the person may set a limit for. */
	jobTitles: ReadonlyArray<JobTitleOption>;
	/** Saves the limit; a rejection is shown in the dialog. */
	onSave: (body: LeaveHeadcountLimitBody) => Promise<unknown>;
	onClose: () => void;
};

const FIELDS = ["periodEndDate", "countedLeaveTypeIds"] as const;
const key = "settings.leave.headcountLimitDialog";
const words = "settings.leave.headcountLimits.words";

/** The words of each card, by what it stands for. */
const PERIOD_WORDS = {
	ALWAYS: { label: "always", description: "alwaysDescription" },
	BETWEEN_DATES: {
		label: "betweenDates",
		description: "betweenDatesDescription",
	},
} as const;
const ACTION_WORDS = {
	BLOCK_REQUEST: {
		label: "block",
		description: "blockDescription",
		preview: "blocks",
	},
	ALLOW_WITH_WARNING: {
		label: "warn",
		description: "warnDescription",
		preview: "warns",
	},
} as const;

/**
 * Adds a leave headcount limit, or edits one: how many people may be on
 * leave on the same day, for whom, when, which leave counts, and what
 * happens on a full day. The limit as it will read is shown at the top and
 * follows the fields. Applies to offers only what the person manages, as the
 * API's coverage rule allows. Mount when opened and unmount when closed so
 * every attempt starts fresh.
 */
export const LeaveHeadcountLimitDialog = ({
	editing,
	reach,
	leaveTypeOptions,
	jobTitles,
	onSave,
	onClose,
}: LeaveHeadcountLimitDialogProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	const formId = useId();
	const schema = useMemo(() => leaveHeadcountLimitSchema(t), [t]);
	const form = useForm<LeaveHeadcountLimitValues>({
		resolver: zodResolver(schema),
		defaultValues: initialLeaveHeadcountLimitValues(
			editing,
			reach,
			leaveTypeOptions
		),
		mode: "onSubmit",
		reValidateMode: "onChange",
	});
	const {
		control,
		handleSubmit,
		setValue,
		formState: { errors, isSubmitting },
	} = form;
	const [
		maxPeopleOnLeave,
		chosenReach,
		byJobTitle,
		jobTitleIds,
		period,
		periodStartDate,
		periodEndDate,
		repeatsEveryYear,
		action,
	] = useWatch({
		control,
		name: [
			"maxPeopleOnLeave",
			"reach",
			"byJobTitle",
			"jobTitleIds",
			"period",
			"periodStartDate",
			"periodEndDate",
			"repeatsEveryYear",
			"actionWhenLimitReached",
		],
	});
	const submit = useCreateFormSubmit(form, FIELDS, onClose);
	const offeredTitles = offeredJobTitles(
		jobTitles,
		editing?.appliesToJobTitles
	);
	// An edited limit may count a leave type switched off since; it stays on offer.
	const leaveTypes = [
		...leaveTypeOptions,
		...(editing?.countedLeaveTypes ?? []).filter(
			(own) =>
				!leaveTypeOptions.some((type) => type.leaveTypeId === own.leaveTypeId)
		),
	];

	const previewed = {
		...reachedUnitsOf(chosenReach, reach.choices),
		appliesToJobTitles: byJobTitle
			? offeredTitles.filter((title) => jobTitleIds.includes(title.jobTitleId))
			: [],
	};
	const appliesTo = limitAppliesTo(previewed);
	// Until a unit or a job title is picked, the chosen card's own words stand in.
	const where =
		appliesTo.kind !== "WHOLE_COMPANY"
			? limitWhere(previewed, t)
			: byJobTitle
				? t(`${key}.jobTitles`)
				: t(`workspace.unitReach.choices.${chosenReach.appliesTo}`);
	const datesMissing = !periodStartDate || !periodEndDate;
	const when =
		period === "BETWEEN_DATES" && datesMissing
			? t(`${key}.betweenDates`)
			: limitWhen(
					{
						periodStartDate: period === "ALWAYS" ? null : periodStartDate,
						periodEndDate: period === "ALWAYS" ? null : periodEndDate,
						repeatsEveryYear,
					},
					t,
					formattingLocale(i18n)
				);

	const jobTitlesId = `${formId}-job-titles`;
	const jobTitlesError = errors.jobTitleIds?.message;
	const jobTitleField = (
		<FormRow
			required
			error={jobTitlesError}
			htmlFor={jobTitlesId}
			label={t(`${key}.jobTitles`)}
			layout="stacked"
		>
			<Controller
				control={control}
				name="jobTitleIds"
				render={({ field }) => (
					<Select
						ref={field.ref}
						multiple
						aria-labelledby={formRowIds(jobTitlesId).labelId}
						className="w-full"
						disabled={isSubmitting}
						options={jobTitleOptions(offeredTitles, reach.choices.departments)}
						placeholder={t(`${key}.jobTitlesPlaceholder`)}
						selectAllLabel={t("workspace.unitReach.selectAll")}
						status={jobTitlesError ? "error" : undefined}
						value={field.value}
						aria-describedby={
							jobTitlesError ? formRowIds(jobTitlesId).errorId : undefined
						}
						onChange={field.onChange}
					/>
				)}
			/>
		</FormRow>
	);
	const dateField = (
		field: "periodStartDate" | "periodEndDate"
	): FunctionComponent => {
		const id = `${formId}-${field}`;
		const ids = formRowIds(id);
		const error = errors[field]?.message;
		return (
			<FormRow
				required
				className="sm:flex-1"
				error={error}
				htmlFor={id}
				label={t(`${key}.${field}`)}
				layout="stacked"
			>
				<Controller
					control={control}
					name={field}
					render={({ field: date }) => (
						<DatePicker
							ref={date.ref}
							aria-describedby={error ? ids.errorId : undefined}
							aria-invalid={Boolean(error)}
							aria-labelledby={ids.labelId}
							className="w-full"
							disabled={isSubmitting}
							id={id}
							label={t(`${key}.${field}`)}
							mode="single"
							name={date.name}
							placeholder={t(`${key}.datePlaceholder`)}
							status={error ? "error" : undefined}
							value={date.value}
							onBlur={date.onBlur}
							onChange={date.onChange}
						/>
					)}
				/>
			</FormRow>
		);
	};
	const cardGroup = (
		name: "period" | "whenFull",
		cards: ReactNode
	): ReactElement => {
		const id = `${formId}-${name}`;
		return (
			<div className="flex flex-col gap-2">
				<p className="text-sm text-neutral-800" id={id}>
					{t(`${key}.${name}`)}
				</p>
				<div aria-labelledby={id} className="grid gap-3" role="radiogroup">
					{cards}
				</div>
			</div>
		);
	};

	return (
		<CreateFormDialog
			alertRef={submit.alertRef}
			cancelLabel={t(`${key}.cancel`)}
			description={t(`${key}.description`)}
			formId={formId}
			message={submit.message}
			submitLabel={t(editing ? `${key}.editSubmit` : `${key}.submit`)}
			submitting={isSubmitting}
			title={t(editing ? `${key}.editTitle` : `${key}.title`)}
			onClose={submit.close}
			onSubmit={(event) =>
				handleSubmit(async (values) => {
					await submit.run(
						() => onSave(leaveHeadcountLimitBodyOf(values)),
						(error) => saveLimitRefusal(error, t)
					);
				})(event)
			}
		>
			<Callout aria-live="polite" tone="neutral">
				<span className="block text-xs font-normal text-neutral-700">
					{t(`${key}.readsAs`)}
				</span>
				<span className="block">
					{limitSentence({ maxPeopleOnLeave, appliesTo }, t)}
				</span>
				<span className="block font-normal text-neutral-700">
					{[where, when, t(`${words}.${ACTION_WORDS[action].preview}`)].join(
						" · "
					)}
				</span>
			</Callout>
			<div className="flex items-center justify-between gap-4">
				<div>
					<p className="text-sm text-neutral-800">{t(`${key}.maxPeople`)}</p>
					<p className="text-xs text-neutral-600">
						{t(`${key}.maxPeopleHint`)}
					</p>
				</div>
				<Controller
					control={control}
					name="maxPeopleOnLeave"
					render={({ field }) => (
						<NumberStepper
							disabled={isSubmitting}
							label={t(`${key}.maxPeople`)}
							max={MAX_PEOPLE_ON_LEAVE}
							value={field.value}
							onChange={field.onChange}
						/>
					)}
				/>
			</div>
			<Controller
				control={control}
				name="reach"
				render={({ field }) => (
					<UnitReachField
						choices={reach.choices}
						disabled={isSubmitting}
						idPrefix={`${formId}-reach`}
						reaches={reach.reaches}
						value={field.value}
						error={
							errors.reach?.branchIds?.message ??
							errors.reach?.departmentIds?.message
						}
						extraChoice={
							offeredTitles.length === 0
								? undefined
								: {
										label: t(`${key}.jobTitles`),
										description: t(`${key}.jobTitlesDescription`),
										checked: byJobTitle,
										control: jobTitleField,
										onChoose: (): void => {
											setValue("byJobTitle", true);
											// No unit is asked for or sent while job titles say who.
											field.onChange({ ...field.value, appliesTo: "COMPANY" });
										},
									}
						}
						onChange={(value) => {
							setValue("byJobTitle", false);
							field.onChange(value);
						}}
					/>
				)}
			/>
			<Controller
				control={control}
				name="period"
				render={({ field }) =>
					cardGroup(
						"period",
						LIMIT_PERIODS.map((choice) => (
							<RadioCard
								key={choice}
								checked={field.value === choice}
								description={t(`${key}.${PERIOD_WORDS[choice].description}`)}
								disabled={isSubmitting}
								label={t(`${key}.${PERIOD_WORDS[choice].label}`)}
								name={`${formId}-period`}
								value={choice}
								onChange={field.onChange}
							/>
						))
					)
				}
			/>
			{period === "BETWEEN_DATES" && (
				<>
					<div className="flex flex-col gap-6 sm:flex-row">
						{dateField("periodStartDate")}
						{dateField("periodEndDate")}
					</div>
					<Controller
						control={control}
						name="repeatsEveryYear"
						render={({ field }) => (
							<Checkbox
								checked={field.value}
								disabled={isSubmitting}
								label={t(`${key}.repeatsEveryYear`)}
								name={field.name}
								onBlur={field.onBlur}
								onChange={(event) => {
									field.onChange(event.target.checked);
								}}
							/>
						)}
					/>
				</>
			)}
			<Controller
				control={control}
				name="countedLeaveTypeIds"
				render={({ field }) => (
					<fieldset className="flex min-w-0 flex-col gap-2">
						<legend className="mb-2 text-sm text-neutral-800">
							{t(`${key}.leaveTypes`)}
						</legend>
						{leaveTypes.map((type) => (
							<Checkbox
								key={type.leaveTypeId}
								checked={field.value.includes(type.leaveTypeId)}
								disabled={isSubmitting}
								label={type.name}
								onChange={(event) => {
									field.onChange(
										event.target.checked
											? [...field.value, type.leaveTypeId]
											: field.value.filter((id) => id !== type.leaveTypeId)
									);
								}}
							/>
						))}
						{errors.countedLeaveTypeIds?.message && (
							<ErrorText>{errors.countedLeaveTypeIds.message}</ErrorText>
						)}
					</fieldset>
				)}
			/>
			<Controller
				control={control}
				name="actionWhenLimitReached"
				render={({ field }) =>
					cardGroup(
						"whenFull",
						LEAVE_HEADCOUNT_LIMIT_ACTIONS.map((choice) => (
							<RadioCard
								key={choice}
								checked={field.value === choice}
								description={t(`${key}.${ACTION_WORDS[choice].description}`)}
								disabled={isSubmitting}
								label={t(`${key}.${ACTION_WORDS[choice].label}`)}
								name={`${formId}-when-full`}
								value={choice}
								onChange={field.onChange}
							/>
						))
					)
				}
			/>
		</CreateFormDialog>
	);
};
