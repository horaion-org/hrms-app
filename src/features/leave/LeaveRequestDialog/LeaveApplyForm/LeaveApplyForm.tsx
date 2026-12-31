import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { ISO_DATE_FORMAT } from "@/common/isoDate";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Refusal } from "@/common/refusal";
import type { FunctionComponent } from "@/common/types";
import type { CalendarDayTag } from "@/components/forms/Calendar";
import { DatePicker } from "@/components/forms/DatePicker";
import { FormRow, formRowIds } from "@/components/forms/FormRow";
import { Select } from "@/components/forms/Select";
import { Textarea } from "@/components/forms/Textarea";
import { TimeSelect } from "@/components/forms/TimeSelect";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { Dialog } from "@/components/ui/Dialog";
import {
	LEAVE_NOTES_MAX_LENGTH,
	LEAVE_REMARK_MAX_LENGTH,
	leaveOptionsQuery,
	rosteredDaysQuery,
} from "@/features/leave/api";
import {
	dayPortionBody,
	dayPortionChoiceOf,
	dayPortionOptions,
	dayPortionTimes,
	FULL_DAY_VALUE,
} from "@/features/leave/dayPortion";
import { durationText, minutesBetween } from "@/features/leave/leaveLength";
import type { ApplyField } from "@/features/leave/leaveRefusal";
import { daysWithin } from "@/features/leave/fullDays";
import type { DayOverHeadcountLimit } from "@/features/leave/leaveHeadcountLimitDays";
import { leaveTypeOptions } from "@/features/leave/leaveTypeOptions";
import { durationShort } from "@/features/employmentTerms/hours";
import {
	memberTimeOffBalanceQuery,
	myTimeOffBalanceQuery,
} from "@/features/employmentTerms/timeOffBalance";
import type { LeaveRequestBody } from "@/features/leave/types";
import { useDaysOverHeadcountLimits } from "@/features/leave/useDaysOverHeadcountLimits";
import {
	ApplyEmployeePicker,
	type ApplyEmployees,
} from "./ApplyEmployeePicker";
import { FullDaysNotice } from "../FullDaysNotice";
import { RosteredDaysNotice } from "../RosteredDaysNotice";

export type { ApplyEmployees } from "./ApplyEmployeePicker";
import { remarksText } from "./remarksText";

export type LeaveApplyFormProps = {
	/**
	 * With it, the form reads the leave types that apply to the person the
	 * leave is for, and tells which chosen days hold a shift.
	 */
	companyId?: string;
	/** A reviewer records approved leave: a required remark, and rostered days must be confirmed. */
	recording?: boolean;
	/** Who leave may be applied for; left out when the caller applies for themself. */
	employees?: ApplyEmployees;
	/**
	 * The caller may read the chosen person's time off earned
	 * (`member_employment_terms:read`); their own is always read.
	 */
	readsTimeOff?: boolean;
	/** While the application is being sent. */
	busy: boolean;
	/** Why the last application was refused: on a field, or as the form's alert. */
	refusal?: Refusal<ApplyField>;
	onClose: () => void;
	/** `membershipId` is null when the caller applies for themself. */
	onCreate: (membershipId: string | null, body: LeaveRequestBody) => void;
};

/** What a host hands the form through `LeaveRequestDialog`; the dialog adds the company, `recording` and closing. */
export type LeaveApplyFormInput = Omit<
	LeaveApplyFormProps,
	"companyId" | "recording" | "onClose"
>;

/**
 * A new leave application, for the caller or on a person's behalf: the
 * person, the leave type, the dates and the remarks, which a type with
 * `requiresReason` asks for as a reason. The types offered are those that
 * apply to that person's home Department (the API's ADR-0077), read here
 * once the person is known, grouped by how they are counted. On one date,
 * with a type that can be taken in part days, it also asks how much of the
 * day: the full day, one of the person's leave durations, or their own
 * times (Custom). It only collects; the caller sends.
 */
export const LeaveApplyForm = ({
	companyId,
	recording = false,
	employees,
	readsTimeOff = false,
	busy,
	refusal,
	onClose,
	onCreate,
}: LeaveApplyFormProps): FunctionComponent => {
	const { t } = useTranslation();
	const id = useId();
	const [membershipId, setMembershipId] = useState("");
	const [chosenType, setChosenType] = useState<string | null>(null);
	const today = dayjs().format(ISO_DATE_FORMAT);
	const [dates, setDates] = useState({ start: today, end: today });
	// The applicant's remarks, sent as the API's `notes`. A leave type that asks for a reason makes them required
	// and relabels them "Reason for leave"; that is not the reviewer's rejection reason.
	const [remarks, setRemarks] = useState("");
	const [missingRemarks, setMissingRemarks] = useState(false);
	const [takeOffConfirmed, setTakeOffConfirmed] = useState(false);
	const [chosenPortion, setChosenPortion] = useState(FULL_DAY_VALUE);
	const [customTimes, setCustomTimes] = useState({ start: "", end: "" });
	const own = employees === undefined;
	const chosen = employees?.options.find(
		(person) => person.membershipId === membershipId
	);
	const fields = refusal?.fields ?? {};
	const remarksIds = formRowIds(`${id}-remarks`);
	// Until the person is known there is nothing to offer: the types depend on their Department.
	const personKnown = own || chosen !== undefined;
	const optionsReadable = companyId !== undefined && personKnown;
	const options = useQuery(
		leaveOptionsQuery(companyId ?? "", chosen?.membershipId, optionsReadable)
	);
	const leaveTypes = optionsReadable ? (options.data?.leaveTypes ?? []) : [];
	const typeOptions = leaveTypeOptions(leaveTypes, t);
	// The first type offered is chosen until the person picks one; a pick that no longer applies (another person
	// was chosen) falls back the same way.
	const typeCode = typeOptions.some((option) => option.value === chosenType)
		? (chosenType ?? "")
		: (typeOptions[0]?.value ?? "");
	const noTypesApply =
		optionsReadable && options.isSuccess && typeOptions.length === 0;
	const chosenLeaveType = leaveTypes.find(
		(leaveType) => leaveType.code === typeCode
	);
	// Off in lieu draws on the time off a person earned (API ADR-0126): the form says how much is left.
	const earnedType = chosenLeaveType?.grantKind === "EARNED";
	const ownTimeOff = useQuery(
		myTimeOffBalanceQuery(companyId ?? "", own && earnedType && optionsReadable)
	).data;
	const memberTimeOff = useQuery(
		memberTimeOffBalanceQuery(
			companyId ?? "",
			chosen?.membershipId ?? "",
			!own && earnedType && optionsReadable && readsTimeOff
		)
	).data;
	const timeOffBalance = own ? ownTimeOff : memberTimeOff;
	const remarksRequired =
		recording || (chosenLeaveType?.requiresReason ?? false);
	const typeAllowsPartDays = chosenLeaveType?.allowsPartDays ?? false;
	const oneDate = dates.start === dates.end;
	const durations = optionsReadable ? (options.data?.durations ?? []) : [];
	const portionOptions = dayPortionOptions(durations, t);
	// Part days are one date of a type that allows them; otherwise, or when the pick no longer applies, the full day.
	const partDaysOffered = oneDate && typeAllowsPartDays;
	const portionValue =
		partDaysOffered &&
		portionOptions.some((option) => option.value === chosenPortion)
			? chosenPortion
			: FULL_DAY_VALUE;
	const portion = dayPortionChoiceOf(portionValue);
	const customMinutes =
		customTimes.start && customTimes.end
			? minutesBetween(customTimes.start, customTimes.end)
			: 0;
	const customIncomplete = portion.kind === "CUSTOM" && customMinutes === 0;
	const portionIds = formRowIds(`${id}-portion`);
	const remarksWords = remarksText(t, recording, remarksRequired);
	const remarksError =
		missingRemarks && remarksRequired ? remarksWords.missing : fields.notes;
	const typeError = fields.type ? `${id}-type-error` : undefined;
	const rosterReadable =
		companyId !== undefined && (own || chosen !== undefined);
	const rostered = useQuery(
		rosteredDaysQuery(
			companyId ?? "",
			// With part of the day chosen, each day says what the leave would do to its shift.
			{ ...dates, ...dayPortionTimes(portion, durations, customTimes) },
			chosen?.membershipId,
			rosterReadable
		)
	);
	// Before a person is chosen the key falls back to the reader's own days: never show those.
	const rosteredDays = rosterReadable ? (rostered.data ?? []) : [];
	// Recording on days not read yet is how a 409 comes back with nothing to confirm.
	const rosterUnknown =
		recording && rosterReadable && (rostered.isFetching || rostered.isError);
	const fullDays = useDaysOverHeadcountLimits(
		companyId,
		typeCode,
		chosen?.membershipId,
		optionsReadable
	);
	// Only one's own application is ever refused for a full day; for someone else every full day is a warning.
	const isBlocked = (day: DayOverHeadcountLimit): boolean =>
		own && day.action === "BLOCK_REQUEST";
	const fullDayOn = (date: string): DayOverHeadcountLimit | undefined =>
		fullDays.find((day) => day.date === date);
	const dayTag = (date: string): CalendarDayTag | undefined => {
		const day = fullDayOn(date);
		return (
			day && {
				text: t("leave.fullDays.tag"),
				tone: isBlocked(day) ? "neutral" : "warning",
			}
		);
	};
	const chosenFullDays = daysWithin(fullDays, dates);
	const chosenBlockedDays = chosenFullDays.filter(isBlocked);
	const incomplete =
		(!own && !chosen) ||
		typeCode === "" ||
		customIncomplete ||
		rosterUnknown ||
		chosenBlockedDays.length > 0 ||
		(recording && rosteredDays.length > 0 && !takeOffConfirmed);
	return (
		<Dialog
			open
			footer={
				<div className="flex justify-end gap-3">
					<Button variant="cancel" onClick={onClose}>
						{t("leave.cancel")}
					</Button>
					<Button disabled={incomplete || busy} form={id} type="submit">
						{t(recording ? "leave.recordConfirm" : "leave.submit")}
					</Button>
				</div>
			}
			title={t(
				recording
					? "leave.recordAction"
					: own
						? "leave.applyOwn"
						: "leave.apply"
			)}
			onClose={onClose}
		>
			<form
				noValidate
				className="space-y-6"
				id={id}
				onSubmit={(event) => {
					event.preventDefault();
					if (incomplete) return;
					const trimmedRemarks = remarks.trim();
					if (remarksRequired && trimmedRemarks === "") {
						setMissingRemarks(true);
						return;
					}
					onCreate(own ? null : (chosen?.membershipId ?? null), {
						leaveType: typeCode,
						startDate: dates.start,
						endDate: dates.end,
						...dayPortionBody(portion, customTimes),
						...(trimmedRemarks === "" ? {} : { notes: trimmedRemarks }),
						...(recording
							? { takeOffRosteredDays: rosteredDays.length > 0 }
							: {}),
					});
				}}
			>
				{refusal?.message && (
					<p className="text-sm text-error-700" role="alert">
						{refusal.message}
					</p>
				)}
				{!own && (
					<ApplyEmployeePicker
						employees={employees}
						error={fields.employee}
						id={id}
						membershipId={membershipId}
						onChoose={setMembershipId}
					/>
				)}
				<div className="space-y-2">
					<p className="text-sm font-medium" id={`${id}-type`}>
						{t("leave.type")}
					</p>
					{options.isError ? (
						<Callout role="alert" tone="warning">
							{t("leave.typesFailed")}{" "}
							<Button
								variant="textlink"
								onClick={() => {
									void options.refetch();
								}}
							>
								{t("leave.retry")}
							</Button>
						</Callout>
					) : noTypesApply ? (
						<Callout tone="info">
							{own
								? t("leave.noTypesApplyOwn")
								: t("leave.noTypesApply", { name: chosen?.displayName })}
						</Callout>
					) : (
						<Select
							aria-describedby={typeError}
							aria-labelledby={`${id}-type`}
							className="w-full"
							disabled={!optionsReadable || options.isPending}
							options={typeOptions}
							status={fields.type ? "error" : undefined}
							value={typeCode}
							placeholder={
								!personKnown
									? t("leave.choosePersonFirst")
									: options.isPending
										? t("leave.typesLoading")
										: undefined
							}
							onChange={setChosenType}
						/>
					)}
					{fields.type && (
						<p
							className="text-sm text-error-700"
							id={`${id}-type-error`}
							role="alert"
						>
							{fields.type}
						</p>
					)}
					{earnedType && timeOffBalance && (
						<p className="text-sm text-neutral-700">
							{t("leave.timeOffBalance", {
								balance: durationShort(timeOffBalance.balanceMinutes, t),
							})}
						</p>
					)}
				</div>
				<div className="space-y-2">
					<p className="text-sm font-medium">{t("leave.applyPeriod")}</p>
					<DatePicker
						dayTag={dayTag}
						label={t("leave.applyPeriod")}
						value={dates}
						isDateDisabled={(date) => {
							const day = fullDayOn(date);
							return day !== undefined && isBlocked(day);
						}}
						onChange={setDates}
					/>
					{chosenBlockedDays.length > 0 ? (
						<FullDaysNotice days={chosenBlockedDays} outcome="REFUSED" />
					) : (
						<FullDaysNotice
							days={chosenFullDays}
							outcome={own ? "WARNED" : "FOR_SOMEONE_ELSE"}
						/>
					)}
					{!oneDate && typeAllowsPartDays && (
						<p className="text-sm text-neutral-700">
							{t("leave.portion.severalDays")}
						</p>
					)}
					{/* A blocked day holds Submit back, so an earlier refusal no longer says why. */}
					{fields.endDate && chosenBlockedDays.length === 0 && (
						<p className="text-sm text-error-700" role="alert">
							{fields.endDate}
						</p>
					)}
				</div>
				{partDaysOffered && (
					<FormRow
						error={fields.duration}
						htmlFor={`${id}-portion`}
						label={t("leave.portion.label")}
						layout="stacked"
					>
						<Select
							aria-labelledby={portionIds.labelId}
							className="w-full"
							options={portionOptions}
							status={fields.duration ? "error" : undefined}
							value={portionValue}
							aria-describedby={
								fields.duration ? portionIds.errorId : undefined
							}
							onChange={setChosenPortion}
						/>
					</FormRow>
				)}
				{portion.kind === "CUSTOM" && (
					<div className="flex flex-col gap-6 sm:flex-row">
						{(["start", "end"] as const).map((edge) => {
							const timeIds = formRowIds(`${id}-${edge}`);
							// Equal times hold Submit back; say why under the end, as the duration dialog does.
							const error =
								edge === "end" &&
								customTimes.start !== "" &&
								customTimes.start === customTimes.end
									? t("leave.portion.timesEqual")
									: undefined;
							const hint =
								edge === "end" && customMinutes > 0
									? t(
											customTimes.end < customTimes.start
												? "leave.portion.lengthNextDay"
												: "leave.portion.length",
											{ length: durationText(customMinutes, t) }
										)
									: undefined;
							return (
								<FormRow
									key={edge}
									required
									className="sm:flex-1"
									error={error}
									hint={hint}
									htmlFor={`${id}-${edge}`}
									label={t(`leave.portion.${edge}`)}
									layout="stacked"
								>
									<TimeSelect
										aria-labelledby={timeIds.labelId}
										className="w-full"
										placeholder={t("leave.portion.chooseTime")}
										value={customTimes[edge]}
										aria-describedby={
											error
												? timeIds.errorId
												: hint
													? timeIds.hintId
													: undefined
										}
										onChange={(time) => {
											setCustomTimes((times) => ({ ...times, [edge]: time }));
										}}
									/>
								</FormRow>
							);
						})}
					</div>
				)}
				<RosteredDaysNotice
					confirmed={recording ? takeOffConfirmed : undefined}
					days={rosteredDays}
					name={chosen?.displayName}
					onConfirmedChange={setTakeOffConfirmed}
					onRetry={
						recording && rostered.isError
							? (): void => {
									void rostered.refetch();
								}
							: undefined
					}
				/>
				<FormRow
					error={remarksError}
					hint={remarksWords.hint}
					htmlFor={`${id}-remarks`}
					label={remarksWords.label}
					layout="stacked"
					required={remarksRequired}
					counter={
						recording
							? undefined
							: t("leave.remarksCounter", { count: remarks.length })
					}
				>
					<Textarea
						id={`${id}-remarks`}
						placeholder={remarksWords.placeholder}
						required={remarksRequired}
						status={remarksError ? "error" : undefined}
						value={remarks}
						aria-describedby={
							remarksError ? remarksIds.errorId : remarksIds.hintId
						}
						maxLength={
							recording ? LEAVE_REMARK_MAX_LENGTH : LEAVE_NOTES_MAX_LENGTH
						}
						onChange={(event) => {
							setRemarks(event.target.value);
							setMissingRemarks(false);
						}}
					/>
				</FormRow>
			</form>
		</Dialog>
	);
};
