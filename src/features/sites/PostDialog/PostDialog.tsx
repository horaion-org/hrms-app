import { zodResolver } from "@hookform/resolvers/zod";
import {
	useId,
	useMemo,
	useState,
	type ReactElement,
	type ReactNode,
} from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import type { Refusal } from "@/common/refusal";
import type { FunctionComponent } from "@/common/types";
import { todayDate } from "@/components/forms/Calendar";
import { Combobox } from "@/components/forms/Combobox";
import { DaysMultiSelect } from "@/components/forms/DaysMultiSelect";
import { FormRow, formRowIds } from "@/components/forms/FormRow";
import { Input } from "@/components/forms/Input";
import { NumberStepper } from "@/components/forms/NumberStepper";
import { RadioCard } from "@/components/forms/RadioCard";
import { Select } from "@/components/forms/Select";
import { TimeSelect } from "@/components/forms/TimeSelect";
import { Checkbox } from "@/components/ui/Checkbox";
import { activeByRank } from "@/features/grades/gradeOrder";
import { useGrades } from "@/features/grades/useGrades";
import { CreateFormDialog } from "@/features/organisation/CreateFormDialog";
import { useCreateFormSubmit } from "@/features/organisation/useCreateFormSubmit";
import {
	useDepartments,
	useJobTitles,
} from "@/features/organisation/useOrganisationList";
import type {
	DepartmentShift,
	ShiftBody,
} from "@/features/scheduling/shifts/api";
import { useShiftActions } from "@/features/scheduling/shifts/useShiftActions";
import { useSkillOverview } from "@/features/skills/useSkillCatalogue";
import {
	OFFICERS_PER_SHIFT_MAX,
	POST_CODE_MAX_LENGTH,
	type Post,
	type Site,
} from "@/features/sites/api";
import { presetCoverage } from "@/features/sites/coverage";
import { eligibleJobTitleIds } from "@/features/sites/eligibleJobTitles";
import {
	POST_STATUSES,
	PRESET_KEYS,
	initialPostValues,
	postBodyOf,
	postSchema,
	slotsOf,
	type PostValues,
} from "@/features/sites/PostDialog/schema";
import { ShiftNotSavedError, saveInOrder } from "@/features/sites/saveInOrder";
import { postSaveRefusal, type PostField } from "@/features/sites/siteRefusal";
import {
	PRESETS,
	postTypeOptions,
	postShiftBodies,
	retitledShiftBody,
} from "@/features/sites/shiftPresets";
import { useCreatePost, useUpdatePost } from "@/features/sites/usePosts";
import { departmentScope } from "@/features/workspace/scopes";
import { useAccess } from "@/features/workspace/useAccess";

export type PostDialogProps = {
	companyId: string;
	site: Site;
	/** Set to edit an existing post; its status is then offered and no shifts are made. */
	editing?: Post;
	/** The edited post's live shifts, to give them the job titles a new minimum grade allows. */
	postShifts?: ReadonlyArray<DepartmentShift>;
	onClose: () => void;
};

const FIELDS = ["code", "name", "departmentId"] as const;
const key = "organisation.sites.postDialog";
const BY_NAME = {
	sort: { field: "name", desc: false },
	status: "ACTIVE",
} as const;

/**
 * Adds a post to a site, or edits one. A new post may get its shifts in one
 * go from a preset: the post is saved first, then each shift in order; a
 * refused shift leaves the post saved and offers to try the rest again.
 * Without `shift:create` at the department, shifts are left to a scheduler.
 * Mount when opened and unmount when closed so every attempt starts fresh.
 */
export const PostDialog = ({
	companyId,
	site,
	editing,
	postShifts = [],
	onClose,
}: PostDialogProps): FunctionComponent => {
	const { t } = useTranslation();
	const access = useAccess();
	const formId = useId();
	const fieldId = (field: string): string => `${formId}-${field}`;
	const schema = useMemo(() => postSchema(t), [t]);
	const form = useForm<PostValues>({
		resolver: zodResolver(schema),
		defaultValues: initialPostValues(editing),
		mode: "onSubmit",
		reValidateMode: "onChange",
	});
	const {
		register,
		control,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = form;
	const [code, name, departmentId, minimumGradeId, preset] = useWatch({
		control,
		name: ["code", "name", "departmentId", "minimumGradeId", "preset"],
	});
	const [today] = useState(() => todayDate(Date.now()));
	const [typeQuery, setTypeQuery] = useState("");
	const [createdTypes, setCreatedTypes] = useState<Array<string>>([]);
	// Once the post is saved, the shifts still to save; "Try the rest again" carries on with them.
	const [savedPost, setSavedPost] = useState<Post>();
	const [remaining, setRemaining] = useState<Array<ShiftBody>>();
	const departments = useDepartments(companyId, {
		...BY_NAME,
		branchId: site.branchId,
	});
	const grades = useGrades(companyId);
	const skills = useSkillOverview(companyId, { status: "ACTIVE", asOf: today });
	const jobTitles = useJobTitles(
		companyId,
		{ ...BY_NAME, departmentId },
		departmentId !== ""
	);
	const createPost = useCreatePost(companyId);
	const updatePost = useUpdatePost(companyId);
	const shiftActions = useShiftActions(companyId);
	const submit = useCreateFormSubmit(form, FIELDS, onClose);
	const ladder = activeByRank(grades.data ?? []);
	const eligible = eligibleJobTitleIds(
		jobTitles.status === "ready" ? jobTitles.items : [],
		ladder,
		minimumGradeId || null
	);
	const makesShifts =
		!editing &&
		(departmentId === ""
			? access.canAnywhere("shift:create")
			: access.can("shift:create", departmentScope(departmentId)));
	const gradeChanged =
		editing !== undefined &&
		(editing.minimumGrade?.gradeId ?? "") !== minimumGradeId &&
		postShifts.length > 0;
	const locked = isSubmitting || savedPost !== undefined;
	const unit = { branchId: site.branchId, departmentId };
	const siteRef = { branchId: site.branchId, siteId: site.siteId };

	const save = async (values: PostValues): Promise<void> => {
		if (editing) {
			await updatePost.mutateAsync({
				...siteRef,
				postId: editing.postId,
				body: { ...postBodyOf(values), status: values.status },
			});
			if (!gradeChanged || !values.retitleShifts) return;
			await saveInOrder(
				postShifts,
				(shift) => shift.name,
				(shift) =>
					shiftActions.updateShift.mutateAsync({
						unit: {
							branchId: shift.branchId,
							departmentId: shift.departmentId,
						},
						shiftId: shift.shiftId,
						body: retitledShiftBody(shift, eligible),
					})
			);
			return;
		}
		const post =
			savedPost ??
			(await createPost.mutateAsync({ ...siteRef, body: postBodyOf(values) }));
		setSavedPost(post);
		if (!makesShifts) return;
		await saveInOrder(
			remaining ?? postShiftBodies(post, site, slotsOf(values), eligible),
			(body) => body.name,
			(body) => shiftActions.createShift.mutateAsync({ unit, body })
		);
	};

	const row = (
		field: keyof PostValues,
		input: ReactNode,
		hint?: string
	): ReactElement => (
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
	const labelledBy = (field: keyof PostValues): string =>
		formRowIds(fieldId(field)).labelId;

	return (
		<CreateFormDialog
			alertRef={submit.alertRef}
			cancelLabel={t(`${key}.cancel`)}
			description={t(`${key}.description`, { site: site.code })}
			formId={formId}
			message={submit.message}
			submitDisabled={!code.trim() || !name.trim()}
			submitting={isSubmitting}
			title={t(editing ? `${key}.editTitle` : `${key}.title`)}
			submitLabel={t(
				savedPost
					? `${key}.retry`
					: editing
						? `${key}.editSubmit`
						: `${key}.submit`
			)}
			onClose={submit.close}
			onSubmit={(event) =>
				handleSubmit(async (values) => {
					await submit.run(
						() => save(values),
						(error): Refusal<PostField> => {
							if (error instanceof ShiftNotSavedError && !editing)
								setRemaining(error.remaining as Array<ShiftBody>);
							return postSaveRefusal(
								error,
								values.code,
								editing !== undefined,
								t
							);
						}
					);
				})(event)
			}
		>
			{row(
				"code",
				<Input
					autoFocus
					aria-invalid={Boolean(errors.code)}
					className="w-40"
					disabled={locked}
					id={fieldId("code")}
					maxLength={POST_CODE_MAX_LENGTH}
					placeholder={t(`${key}.codePlaceholder`, { site: site.code })}
					status={errors.code ? "error" : undefined}
					{...register("code")}
				/>
			)}
			{row(
				"name",
				<Input
					aria-invalid={Boolean(errors.name)}
					disabled={locked}
					id={fieldId("name")}
					status={errors.name ? "error" : undefined}
					{...register("name")}
				/>
			)}
			{row(
				"postType",
				<Controller
					control={control}
					name="postType"
					render={({ field }) => (
						<Combobox
							aria-labelledby={labelledBy("postType")}
							disabled={locked}
							emptyText={t(`${key}.typeEmpty`)}
							getKey={(type) => type}
							getLabel={(type) => type}
							id={fieldId("postType")}
							multiple={false}
							options={postTypeOptions(createdTypes, typeQuery)}
							placeholder={t(`${key}.typePlaceholder`)}
							query={typeQuery}
							searchPlaceholder={t(`${key}.typeSearch`)}
							status={errors.postType ? "error" : undefined}
							value={field.value || null}
							onQueryChange={setTypeQuery}
							onChange={(type) => {
								field.onChange(type ?? "");
							}}
							onCreate={(type) => {
								setCreatedTypes((current) => [...current, type]);
								field.onChange(type);
							}}
						/>
					)}
				/>
			)}
			{row(
				"departmentId",
				<Controller
					control={control}
					name="departmentId"
					render={({ field }) => (
						<Select
							aria-labelledby={labelledBy("departmentId")}
							disabled={locked || editing !== undefined}
							name={field.name}
							placeholder={t(`${key}.departmentPlaceholder`)}
							status={errors.departmentId ? "error" : undefined}
							value={field.value}
							options={
								departments.status === "ready"
									? departments.items.map((department) => ({
											value: department.departmentId,
											label: department.name,
										}))
									: []
							}
							onChange={field.onChange}
						/>
					)}
				/>
			)}
			<Controller
				control={control}
				name="officersPerShift"
				render={({ field }) => (
					<NumberStepper
						disabled={locked}
						label={t(`${key}.officersPerShift`)}
						max={OFFICERS_PER_SHIFT_MAX}
						min={1}
						value={field.value}
						onChange={field.onChange}
					/>
				)}
			/>
			{row(
				"minimumGradeId",
				<Controller
					control={control}
					name="minimumGradeId"
					render={({ field }) => (
						<Select
							aria-labelledby={labelledBy("minimumGradeId")}
							disabled={locked}
							name={field.name}
							value={field.value}
							options={[
								{ value: "", label: t(`${key}.noGrade`) },
								...ladder.map((grade) => ({
									value: grade.gradeId,
									label: `${grade.code} · ${grade.name}`,
								})),
							]}
							onChange={field.onChange}
						/>
					)}
				/>
			)}
			{gradeChanged && (
				<Checkbox
					disabled={isSubmitting}
					label={t(`${key}.retitleShifts`, { count: postShifts.length })}
					{...register("retitleShifts")}
				/>
			)}
			{row(
				"requiredSkillIds",
				<Controller
					control={control}
					name="requiredSkillIds"
					render={({ field }) => (
						<Select
							multiple
							aria-labelledby={labelledBy("requiredSkillIds")}
							disabled={locked}
							name={field.name}
							placeholder={t(`${key}.skillsPlaceholder`)}
							value={field.value}
							options={
								skills.status === "ready"
									? skills.items.map((skill) => ({
											value: skill.skillId,
											label: skill.name,
										}))
									: []
							}
							onChange={field.onChange}
						/>
					)}
				/>
			)}
			{editing &&
				row(
					"status",
					<Controller
						control={control}
						name="status"
						render={({ field }) => (
							<Select
								aria-labelledby={labelledBy("status")}
								className="w-60"
								disabled={isSubmitting}
								name={field.name}
								value={field.value}
								options={POST_STATUSES.map((status) => ({
									value: status,
									label: t(`organisation.status.${status}`),
								}))}
								onChange={field.onChange}
							/>
						)}
					/>
				)}
			{!editing && !makesShifts && (
				<p className="text-sm text-neutral-700">
					{t(`${key}.shiftsByScheduler`)}
				</p>
			)}
			{makesShifts && (
				<fieldset className="flex flex-col gap-2">
					<legend className="mb-2 text-sm font-medium text-neutral-900">
						{t(`${key}.preset`)}
					</legend>
					<Controller
						control={control}
						name="preset"
						render={({ field }) => (
							<>
								{PRESET_KEYS.map((presetKey) => (
									<RadioCard
										key={presetKey}
										checked={field.value === presetKey}
										disabled={locked}
										label={t(`${key}.presets.${presetKey}`)}
										name={field.name}
										value={presetKey}
										description={
											presetKey === "custom"
												? undefined
												: presetCoverage(PRESETS[presetKey], t)
										}
										onChange={field.onChange}
									/>
								))}
							</>
						)}
					/>
					{preset === "custom" && (
						<div className="flex flex-wrap gap-4">
							{(["customStart", "customEnd"] as const).map((field) => (
								<Controller
									key={field}
									control={control}
									name={field}
									render={({ field: time }) =>
										row(
											field,
											<TimeSelect
												aria-labelledby={labelledBy(field)}
												disabled={locked}
												name={time.name}
												value={time.value}
												onChange={time.onChange}
											/>
										)
									}
								/>
							))}
							<Controller
								control={control}
								name="customDays"
								render={({ field }) =>
									row(
										"customDays",
										<DaysMultiSelect
											aria-labelledby={labelledBy("customDays")}
											disabled={locked}
											name={field.name}
											value={field.value}
											onChange={field.onChange}
										/>
									)
								}
							/>
						</div>
					)}
				</fieldset>
			)}
		</CreateFormDialog>
	);
};
