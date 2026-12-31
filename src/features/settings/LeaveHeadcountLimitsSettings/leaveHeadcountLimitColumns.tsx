import type { ReactNode } from "react";
import type { TFunction } from "i18next";
import { Badge } from "@/components/ui/Badge";
import type { DataTableColumn } from "@/components/ui/DataTable";
import { LockIcon } from "@/components/ui/LockIcon";
import { OverflowMenuItem } from "@/components/ui/OverflowMenu";
import { limitSentence } from "@/features/leave/leaveHeadcountLimit";
import type { LeaveHeadcountLimit } from "@/features/leaveHeadcountLimits/api";
import {
	limitAppliesTo,
	limitWhen,
	limitWhere,
} from "@/features/leaveHeadcountLimits/limitWords";
import { actionsColumn, nameColumn } from "@/features/organisation/listColumns";

const key = "settings.leave.headcountLimits";

/** A limit as the table lists it: its sentence stands in for the name it does not have. */
export type LeaveHeadcountLimitRow = LeaveHeadcountLimit & { name: string };

export const leaveHeadcountLimitRow = (
	limit: LeaveHeadcountLimit,
	t: TFunction
): LeaveHeadcountLimitRow => ({
	...limit,
	name: limitSentence(
		{
			maxPeopleOnLeave: limit.maxPeopleOnLeave,
			appliesTo: limitAppliesTo(limit),
		},
		t
	),
});

export type LeaveHeadcountLimitColumnsOptions = {
	/** The locale dates are written in. */
	language: string;
	/** Whether the reader holds `leave_headcount_limit:update` anywhere; without it the table only lists. */
	canUpdate: boolean;
	onEdit: (limit: LeaveHeadcountLimitRow) => void;
	onDelete: (limit: LeaveHeadcountLimitRow) => void;
};

/**
 * The leave headcount limits table's columns: the limit as a sentence with
 * where it applies under it, when it counts, and whether a full day blocks
 * or warns; then Edit, and Delete in the menu, on a row the reader may
 * change, or a lock on one that covers people they don't manage. An action
 * newer than the app shows no badge and cannot be edited, since it could not
 * be sent back whole.
 */
export const leaveHeadcountLimitColumns = (
	t: TFunction,
	{ language, canUpdate, onEdit, onDelete }: LeaveHeadcountLimitColumnsOptions
): Array<DataTableColumn<LeaveHeadcountLimitRow>> => {
	const columns: Array<DataTableColumn<LeaveHeadcountLimitRow>> = [
		{
			...nameColumn<LeaveHeadcountLimitRow>(t(`${key}.limit`), (limit) =>
				limitWhere(limit, t)
			),
			// Oldest first, as the API lists them: a sentence is nothing to sort by.
			sortValue: undefined,
		},
		{
			id: "when",
			header: t(`${key}.when`),
			cell: (limit) => limitWhen(limit, t, language),
			// Settings' tables sit in a narrow pane: below 2xl, when it counts reads on the limit's line.
			hideBelow: "2xl",
		},
		{
			id: "whenFull",
			header: t(`${key}.whenFull`),
			headerClassName: "w-30",
			cell: (limit): ReactNode => {
				switch (limit.actionWhenLimitReached) {
					case "BLOCK_REQUEST":
						return <Badge tone="error">{t(`${key}.words.blocks`)}</Badge>;
					case "ALLOW_WITH_WARNING":
						return <Badge tone="warning">{t(`${key}.words.warns`)}</Badge>;
					case "UNKNOWN":
						return null;
				}
			},
		},
	];
	const rowActions = actionsColumn<LeaveHeadcountLimitRow>(
		t,
		(limit) => (
			<OverflowMenuItem
				tone="danger"
				onClick={() => {
					onDelete(limit);
				}}
			>
				{t("organisation.list.deleteItem")}
			</OverflowMenuItem>
		),
		(limit) => limit.actionWhenLimitReached !== "UNKNOWN",
		onEdit
	);
	const actions: DataTableColumn<LeaveHeadcountLimitRow> = {
		...rowActions,
		cell: (limit) =>
			limit.canEdit ? (
				rowActions.cell(limit)
			) : (
				<span className="flex justify-center text-neutral-700">
					<LockIcon className="size-5" title={t(`${key}.lock`)} />
				</span>
			),
	};
	return canUpdate ? [...columns, actions] : columns;
};
