import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { Combobox } from "@/components/forms/Combobox";
import { DaysMultiSelect } from "@/components/forms/DaysMultiSelect";
import { FormRow, formRowIds } from "@/components/forms/FormRow";
import { Input } from "@/components/forms/Input";
import { Select, type SelectOption } from "@/components/forms/Select";
import { SwatchPicker } from "@/components/forms/SwatchPicker";
import { TimeSelect } from "@/components/forms/TimeSelect";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Dialog } from "@/components/ui/Dialog";
import type { BreakLaw } from "@/features/advisories/breakLaw";
import { UnitNameField } from "@/features/organisation/UnitNameField";
import { useCreateFormSubmit } from "@/features/organisation/useCreateFormSubmit";
import {
	paidShiftHours,
	shiftMinutes,
} from "@/features/scheduling/shifts/shiftHours";
import { BreakLawNote } from "@/features/scheduling/shifts/BreakLawNote";
import type { ScheduleShift } from "@/features/scheduling/schedules/api";
import {
	SetupDepartmentField,
	type SetupDepartment,
} from "@/features/scheduling/departmentSetup/SetupDepartmentField";
import type { ShiftBody } from "@/features/scheduling/shifts/api";
import {
	shiftSchema,
	type ShiftFormValues,
	type ShiftValues,
} from "@/features/scheduling/shifts/ShiftDialog/schema";
import { ShiftDayAxis } from "@/features/scheduling/shifts/ShiftDayAxis";
import { ShiftDayBar } from "@/features/scheduling/shifts/ShiftDayBar";
import { dayAxisOf } from "@/features/scheduling/shifts/shiftDayAxis";
import { shiftRefusal } from "@/features/scheduling/shifts/shiftRefusal";
import { SHIFT_COLOURS } from "@/features/scheduling/shifts/shiftColours";
import type { ShiftRoleOptions } from "@/features/scheduling/shifts/useShiftRoleOptions";
import {
	NAME_LIMITS,
	NAME_MAX_LENGTH,
} from "@/features/organisation/nameSchema";

/** The dialog reads only these fields of the shift it edits, a draft's or a department's alike. */
export type ShiftBeingEdited = Pick<
	ScheduleShift,
	| "name"
	| "group"
	| "colour"
	| "startTime"
	| "endTime"
	| "days"
	| "roles"
	| "unpaidBreakMinutes"
	| "carriesOvertime"
>;

export type ShiftDialogProps = {
	/** Set to change one of the department's shifts. */
	editing?: ShiftBeingEdited;
	/** The Department field, shown first: chosen when adding, fixed when editing; left out inside a schedule, whose department is known. */
	department?: SetupDepartment;
	/** What saving the change reaches, said below the last field. */
	impactNote?: string;
	/**
	 * The law on breaks, for people who may read advisories in a country
	 * with the figure: a shift longer than its hours with no unpaid break
	 * gets a note under the break. Never a block: saving still works.
	 */
	breakLaw?: BreakLaw;
	/** The department's active job titles, which the shift's roles are chosen from. */
	roles: ShiftRoleOptions;
	/** The groups the department's shifts already belong to; a new one may be created in place. */
	groups: Array<string>;
	/** Sends the shift; a rejection is explained on its field or as the alert. */
	onSave: (body: ShiftBody) => Promise<unknown>;
	onClose: () => void;
};

/** The fields in the order the form shows them, so a refusal focuses the first. */
const FIELDS = [
	"name",
	"group",
	"startTime",
	"endTime",
	"unpaidBreakMinutes",
	"days",
	"jobTitleIds",
	"colour",
] as const;

const same = (a: string): string => a;

/** A whole day from midnight, so the live bar reads against the clock; an overnight shift runs past it. */
const MIDNIGHT_TO_MIDNIGHT = { startTime: "00:00", endTime: "00:00" };

/**
 * Adds a shift to the department, or changes one; every draft of the
 * department sees it. Name and group come first, then when it runs with a
 * live bar, its days and job titles, and its roster colour last. Mount when
 * opened and unmount when closed so every attempt starts fresh.
 */
export const ShiftDialog = ({
	editing,
	department,
	impactNote,
	breakLaw,
	roles,
	groups,
	onSave,
	onClose,
}: ShiftDialogProps): FunctionComponent => {
	const { t } = useTranslation();
	const key = "scheduling.shifts.dialog";
	const formId = useId();
	const fieldId = (name: keyof ShiftFormValues): string => `${formId}-${name}`;
	const schema = useMemo(() => shiftSchema(t), [t]);
	const form = useForm<ShiftFormValues, unknown, ShiftValues>({
		resolver: zodResolver(schema),
		defaultValues: {
			name: editing?.name ?? "",
			group: editing?.group ?? "",
			colour: editing?.colour ?? "",
			startTime: editing?.startTime ?? "",
			endTime: editing?.endTime ?? "",
			days: editing?.days ?? [],
			jobTitleIds: editing?.roles.map((role) => role.jobTitleId) ?? [],
			unpaidBreakMinutes: editing?.unpaidBreakMinutes ?? 0,
			carriesOvertime: editing?.carriesOvertime ?? false,
		},
		mode: "onSubmit",
		reValidateMode: "onChange",
	});
	const {
		register,
		control,
		handleSubmit,
		setValue,
		trigger,
		formState: { errors, isSubmitting },
	} = form;
	const name = useWatch({ control, name: "name" });
	const startTime = useWatch({ control, name: "startTime" });
	const endTime = useWatch({ control, name: "endTime" });
	const unpaidBreakMinutes = useWatch({ control, name: "unpaidBreakMinutes" });
	// Groups created here exist only in this dialog until a shift is saved with them.
	const [created, setCreated] = useState<Array<string>>([]);
	const [groupQuery, setGroupQuery] = useState("");
	const groupOptions = [...new Set([...groups, ...created])].filter((group) =>
		group.toLowerCase().includes(groupQuery.trim().toLowerCase())
	);
	const { message, alertRef, close, run } = useCreateFormSubmit(
		form,
		FIELDS,
		onClose
	);
	const describedBy = (
		field: keyof ShiftFormValues,
		hint = false
	): string | undefined => {
		const ids = formRowIds(fieldId(field));
		if (errors[field]) return ids.errorId;
		return hint ? ids.hintId : undefined;
	};
	const labelledBy = (field: keyof ShiftFormValues): string =>
		formRowIds(fieldId(field)).labelId;
	const colourOptions = SHIFT_COLOURS.map((colour) => ({
		value: colour.value,
		label: t(`scheduling.shiftColours.${colour.key}`),
	}));
	const roleOptions: Array<SelectOption> =
		roles.status === "ready"
			? roles.items.map((role) => ({
					value: role.jobTitleId,
					label: role.name,
				}))
			: [];
	// Until a Department is chosen there are no roles to offer.
	const departmentMissing =
		department?.kind === "choose" && department.value === "";
	const rolesHint = departmentMissing
		? t(`${key}.rolesNeedDepartment`)
		: roles.status === "pending"
			? t(`${key}.rolesLoading`)
			: roles.status === "hidden"
				? t(`${key}.rolesHidden`)
				: roles.status === "error"
					? t(`${key}.rolesFailed`)
					: roleOptions.length === 0
						? t(`${key}.rolesEmpty`)
						: t(`${key}.rolesHint`);
	const shiftIsTimed = startTime !== "" && endTime !== "";
	const breakFits =
		shiftIsTimed &&
		unpaidBreakMinutes >= 0 &&
		unpaidBreakMinutes < shiftMinutes({ startTime, endTime });
	const liveAxis = dayAxisOf(
		shiftIsTimed
			? [MIDNIGHT_TO_MIDNIGHT, { startTime, endTime }]
			: [MIDNIGHT_TO_MIDNIGHT]
	);
	const breakHint = breakFits
		? t(`${key}.paidHours`, {
				count: paidShiftHours({ startTime, endTime, unpaidBreakMinutes }),
			})
		: t(`${key}.unpaidBreakHint`);
	const timeField = (field: "startTime" | "endTime"): FunctionComponent => (
		<FormRow
			required
			className="sm:flex-1"
			error={errors[field]?.message}
			htmlFor={fieldId(field)}
			label={t(`${key}.${field}`)}
			layout="stacked"
		>
			<Controller
				control={control}
				name={field}
				render={({ field: control }) => (
					<TimeSelect
						ref={control.ref}
						aria-describedby={describedBy(field)}
						aria-labelledby={labelledBy(field)}
						className="w-full"
						name={control.name}
						placeholder={t(`${key}.pleaseSelect`)}
						status={errors[field] ? "error" : undefined}
						value={control.value}
						onChange={(value) => {
							control.onChange(value);
							// The form re-checks only the field that changed, and the break's error depends on the times.
							if (errors.unpaidBreakMinutes) {
								void trigger("unpaidBreakMinutes");
							}
						}}
					/>
				)}
			/>
		</FormRow>
	);

	return (
		<Dialog
			open
			description={department?.kind === "fixed" ? department.label : undefined}
			preventClose={isSubmitting}
			title={t(editing ? `${key}.editTitle` : `${key}.title`)}
			footer={
				<div className="grid grid-cols-2 gap-4">
					<Button disabled={isSubmitting} variant="cancel" onClick={close}>
						{t(`${key}.cancel`)}
					</Button>
					<Button
						disabled={!name.trim() || departmentMissing}
						form={formId}
						loading={isSubmitting}
						type="submit"
					>
						{t(`${key}.submit`)}
					</Button>
				</div>
			}
			onClose={close}
		>
			<form
				noValidate
				aria-busy={isSubmitting}
				className="space-y-6"
				id={formId}
				onSubmit={(event) =>
					handleSubmit(async (values) => {
						await run(
							() => onSave(values),
							(error) =>
								shiftRefusal(error, values.name, editing !== undefined, t)
						);
					})(event)
				}
			>
				{message && (
					<p
						ref={alertRef}
						className="text-sm text-error-700"
						role="alert"
						tabIndex={-1}
					>
						{message}
					</p>
				)}
				{department?.kind === "choose" && (
					<SetupDepartmentField
						department={{
							...department,
							onChange: (departmentId): void => {
								// Roles belong to one Department, so a new one starts them again.
								setValue("jobTitleIds", []);
								department.onChange(departmentId);
							},
						}}
						labels={{
							label: t(`${key}.department`),
							placeholder: t(`${key}.departmentPlaceholder`),
							hint: t(`${key}.departmentHint`),
							empty: t(`${key}.departmentsEmpty`),
						}}
					/>
				)}
				<UnitNameField
					autoFocus
					error={errors.name?.message}
					hint={t(`${key}.nameHint`, NAME_LIMITS)}
					id={fieldId("name")}
					label={t(`${key}.name`)}
					placeholder={t(`${key}.namePlaceholder`)}
					registration={register("name")}
					counter={t(`${key}.nameCounter`, {
						count: name.length,
						max: NAME_MAX_LENGTH,
					})}
				/>
				<FormRow
					required
					error={errors.group?.message}
					hint={t(`${key}.groupHint`)}
					htmlFor={fieldId("group")}
					label={t(`${key}.group`)}
					layout="stacked"
				>
					<Controller
						control={control}
						name="group"
						render={({ field }) => (
							<Combobox
								ref={field.ref}
								aria-describedby={describedBy("group")}
								aria-labelledby={labelledBy("group")}
								emptyText={t(`${key}.groupEmpty`)}
								getKey={same}
								getLabel={same}
								id={fieldId("group")}
								multiple={false}
								options={groupOptions}
								placeholder={t(`${key}.groupPlaceholder`)}
								query={groupQuery}
								searchPlaceholder={t(`${key}.groupSearch`)}
								status={errors.group ? "error" : undefined}
								value={field.value || null}
								onQueryChange={setGroupQuery}
								onChange={(group) => {
									field.onChange(group ?? "");
								}}
								onCreate={(group) => {
									setCreated((current) => [...current, group]);
									setGroupQuery("");
									field.onChange(group);
								}}
							/>
						)}
					/>
				</FormRow>
				<div className="flex flex-col gap-6 sm:flex-row">
					{timeField("startTime")}
					{timeField("endTime")}
				</div>
				{shiftIsTimed && (
					<div className="flex flex-col gap-1">
						<ShiftDayAxis axis={liveAxis} label={t("scheduling.shifts.when")} />
						<ShiftDayBar axis={liveAxis} shift={{ startTime, endTime }} />
					</div>
				)}
				<FormRow
					error={errors.unpaidBreakMinutes?.message}
					hint={breakHint}
					htmlFor={fieldId("unpaidBreakMinutes")}
					label={t(`${key}.unpaidBreak`)}
					layout="stacked"
				>
					<Input
						aria-describedby={describedBy("unpaidBreakMinutes", true)}
						aria-invalid={Boolean(errors.unpaidBreakMinutes)}
						id={fieldId("unpaidBreakMinutes")}
						inputMode="numeric"
						min={0}
						status={errors.unpaidBreakMinutes ? "error" : undefined}
						type="number"
						{...register("unpaidBreakMinutes", { valueAsNumber: true })}
					/>
				</FormRow>
				{breakLaw && shiftIsTimed && (
					<BreakLawNote
						breakLaw={breakLaw}
						shift={{ startTime, endTime, unpaidBreakMinutes }}
					/>
				)}
				<div className="flex flex-col gap-6 sm:flex-row">
					<FormRow
						className="sm:flex-1"
						error={errors.days?.message}
						htmlFor={fieldId("days")}
						label={t(`${key}.days`)}
						layout="stacked"
					>
						<Controller
							control={control}
							name="days"
							render={({ field }) => (
								<DaysMultiSelect
									ref={field.ref}
									aria-describedby={describedBy("days")}
									aria-labelledby={labelledBy("days")}
									className="w-full"
									name={field.name}
									placeholder={t(`${key}.pleaseSelect`)}
									selectAllLabel={t(`${key}.selectAll`)}
									status={errors.days ? "error" : undefined}
									value={field.value}
									onChange={field.onChange}
								/>
							)}
						/>
					</FormRow>
					<FormRow
						className="sm:flex-1"
						error={errors.jobTitleIds?.message}
						hint={rolesHint}
						htmlFor={fieldId("jobTitleIds")}
						label={t(`${key}.roles`)}
						layout="stacked"
					>
						<Controller
							control={control}
							name="jobTitleIds"
							render={({ field }) => (
								<Select
									ref={field.ref}
									multiple
									aria-describedby={describedBy("jobTitleIds", true)}
									aria-labelledby={labelledBy("jobTitleIds")}
									className="w-full"
									disabled={roles.status !== "ready"}
									emptyText={t(`${key}.rolesEmpty`)}
									name={field.name}
									options={roleOptions}
									placeholder={t(`${key}.pleaseSelect`)}
									selectAllLabel={t(`${key}.selectAll`)}
									status={errors.jobTitleIds ? "error" : undefined}
									value={field.value}
									onChange={field.onChange}
								/>
							)}
						/>
					</FormRow>
				</div>
				<Controller
					control={control}
					name="carriesOvertime"
					render={({ field }) => (
						<Checkbox
							checked={field.value}
							description={t(`${key}.carriesOvertimeDescription`)}
							label={t(`${key}.carriesOvertime`)}
							name={field.name}
							onBlur={field.onBlur}
							onChange={(event) => {
								field.onChange(event.target.checked);
							}}
						/>
					)}
				/>
				<FormRow
					required
					error={errors.colour?.message}
					htmlFor={fieldId("colour")}
					label={t(`${key}.colour`)}
					layout="stacked"
				>
					<Controller
						control={control}
						name="colour"
						render={({ field }) => (
							<SwatchPicker
								aria-describedby={describedBy("colour")}
								aria-labelledby={labelledBy("colour")}
								id={fieldId("colour")}
								name={field.name}
								options={colourOptions}
								status={errors.colour ? "error" : undefined}
								value={field.value || undefined}
								onChange={field.onChange}
							/>
						)}
					/>
				</FormRow>
				{impactNote && <p className="text-sm text-neutral-700">{impactNote}</p>}
			</form>
		</Dialog>
	);
};
