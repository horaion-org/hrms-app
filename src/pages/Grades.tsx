import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import { PlusIcon } from "@/components/ui/Icon";
import { OverflowMenuItem } from "@/components/ui/OverflowMenu";
import { PageToolbar } from "@/components/ui/PageToolbar";
import type { Grade } from "@/features/grades/api";
import { gradeColumns } from "@/features/grades/gradeColumns";
import { GradeDialog } from "@/features/grades/GradeDialog";
import { byRank, movedGradeIds } from "@/features/grades/gradeOrder";
import { gradeOrderRefusal } from "@/features/grades/gradeRefusal";
import { useGrades, useReorderGrades } from "@/features/grades/useGrades";
import { failedReadProblem } from "@/features/organisation/listColumns";
import { ListProblem } from "@/features/organisation/ListProblem";
import { Can } from "@/features/workspace/Can";
import { COMPANY_SCOPE } from "@/features/workspace/scopes";
import { useAccess } from "@/features/workspace/useAccess";
import { useCurrentCompanyId } from "@/features/workspace/useCurrentCompany";

const key = "organisation.grades";

/**
 * The company's grade ladder, lowest rank first: each grade's code, name and
 * the least months in the grade below. Read by anyone holding
 * `member_profile:read` somewhere; added, edited and reordered company-wide
 * under the `skill` keys.
 */
export const Grades = (): FunctionComponent => {
	const companyId = useCurrentCompanyId();
	const { t } = useTranslation();
	const access = useAccess();
	const canRead = access.canAnywhere("member_profile:read");
	const canUpdate = access.can("skill:update", COMPANY_SCOPE);
	const canEdit = useCallback(() => canUpdate, [canUpdate]);
	const [creating, setCreating] = useState(false);
	const [editing, setEditing] = useState<Grade>();
	const grades = useGrades(companyId);
	const reorder = useReorderGrades(companyId);
	const ladder = useMemo(() => byRank(grades.data ?? []), [grades.data]);
	const move = useCallback(
		(grade: Grade, direction: "up" | "down"): void => {
			const gradeIds = movedGradeIds(ladder, grade.gradeId, direction);
			if (gradeIds) reorder.mutate(gradeIds);
		},
		[ladder, reorder]
	);
	const columns = useMemo(
		() =>
			gradeColumns(
				t,
				(grade) => (
					<>
						<OverflowMenuItem
							disabled={
								!canUpdate ||
								movedGradeIds(ladder, grade.gradeId, "up") === null
							}
							onClick={() => {
								move(grade, "up");
							}}
						>
							{t(`${key}.moveUp`)}
						</OverflowMenuItem>
						<OverflowMenuItem
							disabled={
								!canUpdate ||
								movedGradeIds(ladder, grade.gradeId, "down") === null
							}
							onClick={() => {
								move(grade, "down");
							}}
						>
							{t(`${key}.moveDown`)}
						</OverflowMenuItem>
					</>
				),
				canEdit,
				setEditing
			),
		[t, canUpdate, canEdit, ladder, move]
	);
	const problem = !canRead
		? { message: t("organisation.list.forbidden"), alert: false }
		: grades.isError
			? failedReadProblem(grades, t(`${key}.failed`), t)
			: undefined;

	return (
		<>
			<h1 className="text-4xl font-medium text-neutral-900">
				{t(`${key}.title`)}
			</h1>
			<p className="mt-4 text-sm text-neutral-800">{t(`${key}.subtitle`)}</p>
			<PageToolbar
				className="mt-10"
				label={t(`${key}.toolbar`)}
				actions={
					<Can at={COMPANY_SCOPE} permission="skill:create">
						<Button
							leadingIcon={<PlusIcon />}
							onClick={() => {
								setCreating(true);
							}}
						>
							{t(`${key}.create`)}
						</Button>
					</Can>
				}
			/>
			{creating && (
				<GradeDialog
					companyId={companyId}
					onClose={() => {
						setCreating(false);
					}}
				/>
			)}
			{editing && (
				<GradeDialog
					key={editing.gradeId}
					companyId={companyId}
					editing={editing}
					onClose={() => {
						setEditing(undefined);
					}}
				/>
			)}
			{reorder.error && (
				<p className="mt-6 text-sm text-error-700" role="alert">
					{gradeOrderRefusal(reorder.error, t)}
				</p>
			)}
			{problem ? (
				<ListProblem problem={problem} />
			) : (
				<DataTable
					className="mt-8"
					columns={columns}
					data={ladder}
					getRowId={(grade) => grade.gradeId}
					label={t(`${key}.label`)}
					emptyState={
						grades.isPending
							? t("organisation.list.loading")
							: t(`${key}.empty`)
					}
				/>
			)}
		</>
	);
};
