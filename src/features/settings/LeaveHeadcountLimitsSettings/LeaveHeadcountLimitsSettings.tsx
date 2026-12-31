import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import { ApiProblemError } from "@/common/problem";
import type { FunctionComponent } from "@/common/types";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable } from "@/components/ui/DataTable";
import { PlusIcon } from "@/components/ui/Icon";
import { Toast } from "@/components/ui/Toast";
import { manageableReach } from "@/features/leaveDurations/manageableReach";
import {
	leaveHeadcountLimitsQuery,
	type LeaveHeadcountLimit,
} from "@/features/leaveHeadcountLimits/api";
import { LeaveHeadcountLimitDialog } from "@/features/leaveHeadcountLimits/LeaveHeadcountLimitDialog";
import { deleteLimitRefusal } from "@/features/leaveHeadcountLimits/leaveHeadcountLimitRefusal";
import { useLeaveHeadcountLimitActions } from "@/features/leaveHeadcountLimits/useLeaveHeadcountLimitActions";
import {
	leaveHeadcountLimitColumns,
	leaveHeadcountLimitRow,
	type LeaveHeadcountLimitRow,
} from "@/features/settings/LeaveHeadcountLimitsSettings/leaveHeadcountLimitColumns";
import { workspaceQuery } from "@/features/workspace/api";
import { retry } from "@/features/workspace/retry";
import { reachChoicesOf } from "@/features/workspace/unitReach";
import { useAccess } from "@/features/workspace/useAccess";

export type LeaveHeadcountLimitsSettingsProps = {
	companyId: string;
};

const UPDATE_KEY = "leave_headcount_limit:update";
const NO_CHOICES = { branches: [], departments: [] };
const key = "settings.leave.headcountLimits";

/**
 * Settings › Leave: how many people may be on leave on the same day.
 * Department admins manage the limits of their own units: the list shows
 * the whole company's limits and those of the reader's units, and a row
 * covering people they don't manage shows a lock instead of its actions
 * (the API's `canEdit`). Adding offers only the reaches they may save.
 */
export const LeaveHeadcountLimitsSettings = ({
	companyId,
}: LeaveHeadcountLimitsSettingsProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	const language = formattingLocale(i18n);
	const access = useAccess();
	const canRead = access.canAnywhere("leave_headcount_limit:read");
	const canUpdate = access.canAnywhere(UPDATE_KEY);
	const list = useQuery(leaveHeadcountLimitsQuery(companyId, canRead));
	const { data: workspace } = useQuery({ ...workspaceQuery, retry });
	const actions = useLeaveHeadcountLimitActions(companyId);
	const reach = useMemo(
		() =>
			manageableReach(
				workspace
					? reachChoicesOf(workspace, companyId, UPDATE_KEY)
					: NO_CHOICES,
				(target) => access.can(UPDATE_KEY, target)
			),
		[workspace, companyId, access]
	);
	const [dialog, setDialog] = useState<{
		editing?: LeaveHeadcountLimit;
	} | null>(null);
	const [deleting, setDeleting] = useState<LeaveHeadcountLimitRow | null>(null);
	const [toast, setToast] = useState<{ id: number; message: string }>();
	const notify = (message: string): void => {
		setToast((previous) => ({ id: (previous?.id ?? 0) + 1, message }));
	};
	const rows = useMemo(
		() =>
			(list.data?.limits ?? []).map((limit) =>
				leaveHeadcountLimitRow(limit, t)
			),
		[list.data, t]
	);
	const columns = useMemo(
		() =>
			leaveHeadcountLimitColumns(t, {
				language,
				canUpdate,
				onEdit: (editing) => {
					setDialog({ editing });
				},
				onDelete: setDeleting,
			}),
		[t, language, canUpdate]
	);
	const forbidden =
		!canRead ||
		(list.error instanceof ApiProblemError && list.error.status === 403);
	const problem = forbidden
		? t(`${key}.hidden`)
		: list.isError
			? t(`${key}.failed`)
			: list.data === undefined
				? t(`${key}.loading`)
				: undefined;
	const remove = actions.deleteLeaveHeadcountLimit;

	return (
		<>
			<div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
				<div>
					<h2 className="text-xl font-semibold text-neutral-900">
						{t(`${key}.title`)}
					</h2>
					<p className="mt-3 text-sm text-neutral-800">
						{t(`${key}.subtitle`)}
					</p>
				</div>
				{/* The dialog offers what the list answered, so there is nothing to add from until it has. */}
				{list.data && reach.reaches.length > 0 && (
					<Button
						className="self-start"
						leadingIcon={<PlusIcon />}
						size="sm"
						onClick={() => {
							setDialog({});
						}}
					>
						{t(`${key}.add`)}
					</Button>
				)}
			</div>
			{problem ? (
				<p
					className="mt-8 text-sm text-neutral-700 data-alert:text-error-700"
					data-alert={list.isError && !forbidden ? true : undefined}
					role={list.isError && !forbidden ? "alert" : undefined}
				>
					{problem}
				</p>
			) : (
				<div className="mt-8">
					<DataTable
						columns={columns}
						data={rows}
						emptyState={t(`${key}.empty`)}
						getRowId={(limit) => limit.leaveHeadcountLimitId}
						label={t(`${key}.title`)}
					/>
				</div>
			)}
			{dialog && list.data && (
				<LeaveHeadcountLimitDialog
					editing={dialog.editing}
					jobTitles={list.data.jobTitleOptions}
					leaveTypeOptions={list.data.leaveTypeOptions}
					reach={reach}
					onClose={() => {
						setDialog(null);
					}}
					onSave={async (body) => {
						const editing = dialog.editing;
						await (editing
							? actions.updateLeaveHeadcountLimit.mutateAsync({
									leaveHeadcountLimitId: editing.leaveHeadcountLimitId,
									body,
								})
							: actions.createLeaveHeadcountLimit.mutateAsync(body));
						notify(t(editing ? `${key}.saved` : `${key}.added`));
					}}
				/>
			)}
			{deleting && (
				<ConfirmDialog
					cancelLabel={t(`${key}.cancel`)}
					confirmLabel={t(`${key}.deleteConfirm`)}
					description={t(`${key}.deleteDescription`, { limit: deleting.name })}
					error={remove.error ? deleteLimitRefusal(remove.error, t) : undefined}
					submitting={remove.isPending}
					title={t(`${key}.deleteTitle`)}
					tone="danger"
					onClose={() => {
						remove.reset();
						setDeleting(null);
					}}
					onConfirm={() => {
						remove.mutate(deleting.leaveHeadcountLimitId, {
							onSuccess: () => {
								setDeleting(null);
								notify(t(`${key}.deleted`));
							},
						});
					}}
				/>
			)}
			{toast && (
				<Toast
					key={toast.id}
					onDismiss={() => {
						setToast(undefined);
					}}
				>
					{toast.message}
				</Toast>
			)}
		</>
	);
};
