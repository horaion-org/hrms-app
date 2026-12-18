import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { formatDate } from "@/components/forms/Calendar";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { DeleteIcon, RoleIcon } from "@/components/ui/Icon";
import type { MemberGrade } from "@/features/grades/api";
import { activeByRank, newestFirst } from "@/features/grades/gradeOrder";
import { memberGradeRemovalRefusal } from "@/features/grades/gradeRefusal";
import { useGrades } from "@/features/grades/useGrades";
import {
	useAddMemberGrade,
	useMemberGrades,
	useRemoveMemberGrade,
} from "@/features/grades/useMemberGrades";
import type { MemberProfileDetail } from "@/features/people/api";
import { GradeEntryDialog } from "@/features/people/GradeEntryDialog";
import { isRefused } from "@/features/people/profileEditAccess";
import { useProgression } from "@/features/people/useProgression";

export type GradesCardProps = {
	companyId: string;
	profile: MemberProfileDetail;
	/** Whether the person viewing may change them (`member_profile:update` at the person's unit); false leaves them read-only. */
	changeable: boolean;
	className?: string;
};

const key = "people.grades";

/** Which dialog is open: adding a grade, or confirming a removal. */
type Open = { kind: "add" } | { kind: "remove"; entry: MemberGrade };

/**
 * A person's grades, the latest start first, each with the day it starts;
 * beneath, the grade they may move up to, from when, and the courses they
 * still need for it. When `changeable`, "Add grade" and Remove on a row,
 * each saved at once. Nothing is drawn when the API refuses the grades.
 */
export const GradesCard = ({
	companyId,
	profile,
	changeable,
	className,
}: GradesCardProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	// Dates follow the browser's region of the app's language (en-GB: day first).
	const locale = formattingLocale(i18n);
	const { membershipId } = profile;
	const loaded = useMemberGrades(companyId, membershipId);
	const progression = useProgression(companyId, membershipId);
	const ladder = useGrades(companyId);
	const add = useAddMemberGrade(companyId, membershipId);
	const remove = useRemoveMemberGrade(companyId, membershipId);
	const [open, setOpen] = useState<Open>();
	const history = useMemo(
		() => (loaded.data ? newestFirst(loaded.data) : undefined),
		[loaded.data]
	);
	const offered = useMemo(() => activeByRank(ladder.data ?? []), [ladder.data]);
	const close = (): void => {
		remove.reset();
		setOpen(undefined);
	};
	const columns = useMemo(
		(): Array<DataTableColumn<MemberGrade>> => [
			{
				id: "grade",
				header: t(`${key}.grade`),
				cell: (entry) =>
					entry.grade
						? `${entry.grade.code} · ${entry.grade.name}`
						: t(`${key}.none`),
			},
			{
				id: "from",
				header: t(`${key}.from`),
				cell: (entry) => formatDate(entry.effectiveFrom, locale),
			},
			...(changeable
				? [
						{
							id: "actions",
							header: t(`${key}.actions`),
							cell: (entry: MemberGrade) => (
								<Button
									variant="icon"
									aria-label={t(`${key}.remove`, {
										grade: entry.grade?.code ?? "",
										date: formatDate(entry.effectiveFrom, locale),
									})}
									onClick={() => {
										setOpen({ kind: "remove", entry });
									}}
								>
									<DeleteIcon />
								</Button>
							),
							headerClassName: "w-20",
						} satisfies DataTableColumn<MemberGrade>,
					]
				: []),
		],
		[t, locale, changeable]
	);
	if (isRefused(loaded.error)) return null;
	const next = progression.data;

	return (
		<Card
			className={className}
			icon={RoleIcon}
			title={t(`${key}.title`)}
			action={
				changeable &&
				history && (
					<Button
						variant="hyperlink"
						onClick={() => {
							setOpen({ kind: "add" });
						}}
					>
						{t(`${key}.add`)}
					</Button>
				)
			}
		>
			{loaded.isPending && (
				<p className="text-sm text-neutral-700">{t(`${key}.loading`)}</p>
			)}
			{loaded.isError && (
				<p className="text-sm text-error-700" role="alert">
					{t(`${key}.failed`)}
				</p>
			)}
			{history?.length === 0 && (
				<p className="text-sm text-neutral-700">{t(`${key}.empty`)}</p>
			)}
			{history && history.length > 0 && (
				<DataTable
					columns={columns}
					data={history}
					getRowId={(entry) => entry.id}
					label={t(`${key}.title`)}
				/>
			)}
			{next && (
				<div className="mt-4 flex flex-col gap-2">
					<p className="text-sm text-neutral-800">
						{t(`${key}.next`, {
							code: next.nextGrade.code,
							date: formatDate(next.eligibleFrom, locale),
						})}
					</p>
					{next.coursesStillNeeded.length > 0 && (
						<div className="flex flex-wrap items-center gap-2">
							<span className="text-sm text-neutral-700">
								{t(`${key}.stillNeeded`)}
							</span>
							{next.coursesStillNeeded.map((course) => (
								<Chip key={course.skillId} label={course.name} />
							))}
						</div>
					)}
				</div>
			)}
			{open?.kind === "add" && (
				<GradeEntryDialog
					grades={offered}
					name={profile.displayName}
					onClose={close}
					onSubmit={async (entry) => {
						await add.mutateAsync(entry);
					}}
				/>
			)}
			{open?.kind === "remove" && (
				<ConfirmDialog
					cancelLabel={t(`${key}.confirmRemove.cancel`)}
					confirmLabel={t(`${key}.confirmRemove.confirm`)}
					description={t(`${key}.confirmRemove.description`)}
					submitting={remove.isPending}
					tone="danger"
					error={
						remove.error
							? memberGradeRemovalRefusal(remove.error, t)
							: undefined
					}
					title={t(`${key}.confirmRemove.title`, {
						grade: open.entry.grade?.code ?? "",
						name: profile.displayName,
					})}
					onClose={close}
					onConfirm={() => {
						remove.mutate(open.entry.id, { onSuccess: close });
					}}
				/>
			)}
		</Card>
	);
};
