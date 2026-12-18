import { useTranslation } from "react-i18next";
import type { GradeSummary } from "@/common/schemas";
import type { FunctionComponent } from "@/common/types";
import { DatePicker } from "@/components/forms/DatePicker";
import { FormRow, formRowIds } from "@/components/forms/FormRow";
import { Input } from "@/components/forms/Input";
import { RadioCard } from "@/components/forms/RadioCard";
import { Select } from "@/components/forms/Select";
import { Checkbox } from "@/components/ui/Checkbox";
import {
	SKILL_REQUIRED_FOR_CHOICES,
	SKILL_REQUIRED_FROM_AGE_MAX,
	type ChosenSkillRequiredFor,
} from "@/features/skills/api";
import {
	withGradeAndAbove,
	type RequirementValue,
} from "@/features/skills/skillRequirement";

const key = "organisation.skills.requirement";

export type RequiredForFieldsProps = {
	/** The active grades, lowest rank first, that may be chosen. */
	grades: ReadonlyArray<GradeSummary>;
	value: RequirementValue;
	onChange: (value: RequirementValue) => void;
	/** Prefixes the ids the fields label themselves with. */
	idPrefix: string;
	disabled: boolean;
	/** Why the chosen grades are refused, shown under them. */
	gradesError?: string;
	/** Why the age is refused, shown under it. */
	fromAgeError?: string;
};

/**
 * Who a skill is required for: nobody, everyone, or chosen grades, ticked
 * one by one or as "this grade and above"; then, when anyone must hold it,
 * from which day and from what age. Both are optional.
 */
export const RequiredForFields = ({
	grades,
	value,
	onChange,
	idPrefix,
	disabled,
	gradesError,
	fromAgeError,
}: RequiredForFieldsProps): FunctionComponent => {
	const { t } = useTranslation();
	const groupId = `${idPrefix}-required-for`;
	const gradesId = `${idPrefix}-grades`;
	const aboveId = `${idPrefix}-grade-and-above`;
	const fromId = `${idPrefix}-from`;
	const fromAgeId = `${idPrefix}-from-age`;
	const fromAgeIds = formRowIds(fromAgeId);
	const toggleGrade = (gradeId: string, ticked: boolean): void => {
		onChange({
			...value,
			gradeIds: ticked
				? [...value.gradeIds, gradeId]
				: value.gradeIds.filter((id) => id !== gradeId),
		});
	};
	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-col gap-2">
				<p className="text-sm text-neutral-800" id={groupId}>
					{t(`${key}.label`)}
				</p>
				<div
					aria-labelledby={groupId}
					className="grid gap-3 sm:grid-cols-3"
					role="radiogroup"
				>
					{SKILL_REQUIRED_FOR_CHOICES.map((choice) => (
						<RadioCard
							key={choice}
							checked={value.requiredFor === choice}
							disabled={disabled}
							label={t(`${key}.choices.${choice}`)}
							name={groupId}
							value={choice}
							onChange={(requiredFor) => {
								onChange({
									...value,
									requiredFor: requiredFor as ChosenSkillRequiredFor,
								});
							}}
						/>
					))}
				</div>
			</div>
			{value.requiredFor === "GRADES" && (
				<FormRow
					error={gradesError}
					htmlFor={gradesId}
					label={t(`${key}.grades`)}
					layout="stacked"
				>
					<div className="flex flex-col gap-3" id={gradesId}>
						{grades.length === 0 && (
							<p className="text-sm text-neutral-700">{t(`${key}.noGrades`)}</p>
						)}
						{grades.map((grade) => (
							<Checkbox
								key={grade.gradeId}
								checked={value.gradeIds.includes(grade.gradeId)}
								disabled={disabled}
								label={`${grade.code} · ${grade.name}`}
								name={`${gradesId}-${grade.gradeId}`}
								onChange={(event) => {
									toggleGrade(grade.gradeId, event.target.checked);
								}}
							/>
						))}
					</div>
				</FormRow>
			)}
			{value.requiredFor === "GRADES" && grades.length > 0 && (
				<FormRow
					htmlFor={aboveId}
					label={t(`${key}.gradeAndAbove`)}
					layout="stacked"
				>
					<Select
						aria-labelledby={formRowIds(aboveId).labelId}
						className="w-full"
						disabled={disabled}
						placeholder={t(`${key}.gradeAndAbovePlaceholder`)}
						value=""
						options={grades.map((grade) => ({
							value: grade.gradeId,
							label: `${grade.code} · ${grade.name}`,
						}))}
						onChange={(gradeId) => {
							onChange({
								...value,
								gradeIds: withGradeAndAbove(value.gradeIds, grades, gradeId),
							});
						}}
					/>
				</FormRow>
			)}
			{value.requiredFor !== "NOBODY" && (
				<div className="grid gap-4 sm:grid-cols-2">
					<FormRow
						hint={t(`${key}.fromHint`)}
						htmlFor={fromId}
						label={t(`${key}.from`)}
						layout="stacked"
					>
						<DatePicker
							clearable
							aria-describedby={formRowIds(fromId).hintId}
							aria-labelledby={formRowIds(fromId).labelId}
							className="w-full"
							disabled={disabled}
							id={fromId}
							label={t(`${key}.from`)}
							mode="single"
							value={value.from}
							onChange={(from) => {
								onChange({ ...value, from });
							}}
						/>
					</FormRow>
					<FormRow
						error={fromAgeError}
						hint={t(`${key}.fromAgeHint`)}
						htmlFor={fromAgeId}
						label={t(`${key}.fromAge`)}
						layout="stacked"
					>
						<Input
							aria-invalid={Boolean(fromAgeError)}
							className="w-40"
							disabled={disabled}
							id={fromAgeId}
							inputMode="numeric"
							max={SKILL_REQUIRED_FROM_AGE_MAX}
							min={1}
							status={fromAgeError ? "error" : undefined}
							type="number"
							value={value.fromAge}
							aria-describedby={
								fromAgeError ? fromAgeIds.errorId : fromAgeIds.hintId
							}
							onChange={(event) => {
								onChange({ ...value, fromAge: event.target.value });
							}}
						/>
					</FormRow>
				</div>
			)}
		</div>
	);
};
