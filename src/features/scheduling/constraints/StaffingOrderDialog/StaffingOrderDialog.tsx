import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import {
	useMovedArrowFocus,
	type MoveDirection,
} from "@/common/useMovedArrowFocus";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { ArrowDownIcon, ArrowUpIcon } from "@/components/ui/Icon";
import type { DepartmentConstraint } from "@/features/scheduling/constraints/api";
import {
	inChosenOrder,
	movedOnePlace,
} from "@/features/scheduling/constraints/staffingOrder";

export type StaffingOrderDialogProps = {
	/** The department's staffing Musts, first filled first. */
	rules: ReadonlyArray<DepartmentConstraint>;
	/** True while the order is being saved; blocks closing and saving twice. */
	submitting?: boolean;
	/** Why the last save was refused. */
	error?: string;
	/** Saves every rule's id, first filled first. */
	onSave: (constraintIds: Array<string>) => void;
	onClose: () => void;
};

const idsOf = (rules: ReadonlyArray<DepartmentConstraint>): Array<string> =>
	rules.map((rule) => rule.constraintId);

/**
 * Sets which of a department's staffing Musts is filled first: one ordered
 * list whose rules move with up and down buttons, each move announced, saved
 * together. Rules added or deleted while it is open join at the bottom or
 * leave, and the moves made so far stay. Mount when opened and unmount when
 * closed.
 */
export const StaffingOrderDialog = ({
	rules,
	submitting = false,
	error,
	onSave,
	onClose,
}: StaffingOrderDialogProps): FunctionComponent => {
	const { t } = useTranslation();
	const key = "scheduling.constraints.staffingOrder";
	const [chosenIds, setChosenIds] = useState(() => idsOf(rules));
	const [announcement, setAnnouncement] = useState("");
	const orderedRules = useMemo(
		() => inChosenOrder(rules, chosenIds),
		[rules, chosenIds]
	);
	const canMove = useCallback(
		(id: string, direction: MoveDirection): boolean =>
			movedOnePlace(idsOf(orderedRules), id, direction) !== null,
		[orderedRules]
	);
	const { containerRef, rememberMove } = useMovedArrowFocus(canMove);
	const move = (
		{ constraintId, name }: DepartmentConstraint,
		direction: MoveDirection
	): void => {
		const movedIds = movedOnePlace(
			idsOf(orderedRules),
			constraintId,
			direction
		);
		if (!movedIds || submitting) return;
		rememberMove(constraintId, direction);
		setChosenIds(movedIds);
		setAnnouncement(
			t(`${key}.moved`, { name, position: movedIds.indexOf(constraintId) + 1 })
		);
	};
	// Arrows stay focusable at either end and while saving (aria-disabled, not disabled), so a keyboard user keeps their place.
	const arrow = (
		rule: DepartmentConstraint,
		direction: MoveDirection
	): FunctionComponent => (
		<Button
			className="aria-disabled:cursor-not-allowed aria-disabled:text-neutral-400"
			data-move={`${rule.constraintId}:${direction}`}
			variant="icon"
			aria-disabled={
				submitting || !canMove(rule.constraintId, direction) || undefined
			}
			aria-label={t(direction === "up" ? `${key}.moveUp` : `${key}.moveDown`, {
				name: rule.name,
			})}
			onClick={() => {
				move(rule, direction);
			}}
		>
			{direction === "up" ? <ArrowUpIcon /> : <ArrowDownIcon />}
		</Button>
	);
	const notSet = rules.every((rule) => rule.staffingRank === null);

	return (
		<Dialog
			open
			description={notSet ? t(`${key}.notSet`) : undefined}
			preventClose={submitting}
			title={t(`${key}.title`)}
			footer={
				<div className="flex flex-wrap justify-end gap-3">
					<Button disabled={submitting} variant="cancel" onClick={onClose}>
						{t("scheduling.constraints.dialog.cancel")}
					</Button>
					<Button
						loading={submitting}
						onClick={() => {
							onSave(idsOf(orderedRules));
						}}
					>
						{t("scheduling.constraints.dialog.submit")}
					</Button>
				</div>
			}
			onClose={onClose}
		>
			{error && (
				<p className="mb-6 text-sm text-error-700" role="alert">
					{error}
				</p>
			)}
			<div ref={containerRef}>
				<ol className="divide-y divide-neutral-300 rounded-xl border border-neutral-400">
					{orderedRules.map((rule, index) => (
						<li
							key={rule.constraintId}
							className="flex items-center gap-3 px-4 py-2"
						>
							<Badge compact>{String(index + 1)}</Badge>
							<span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm text-neutral-900">
								{rule.name}
								{rule.status === "INACTIVE" && (
									<Badge compact className="uppercase">
										{t("scheduling.constraints.statuses.INACTIVE")}
									</Badge>
								)}
							</span>
							<span className="flex shrink-0">
								{arrow(rule, "up")}
								{arrow(rule, "down")}
							</span>
						</li>
					))}
				</ol>
			</div>
			<p aria-live="polite" className="sr-only">
				{announcement}
			</p>
		</Dialog>
	);
};
