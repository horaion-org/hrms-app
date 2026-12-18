import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { ApiProblemError } from "@/common/problem";
import { mapRefusal } from "@/common/refusal";
import type { FunctionComponent } from "@/common/types";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { PlusIcon } from "@/components/ui/Icon";
import { Toast } from "@/components/ui/Toast";
import type {
	ConstraintCategory,
	DepartmentConstraint,
	PolicyLock,
} from "@/features/scheduling/constraints/api";
import { ConstraintDialog } from "@/features/scheduling/constraints/ConstraintDialog";
import { typeGroupsOf } from "@/features/scheduling/constraints/ConstraintDialog/typeGroups";
import { ConstraintRow } from "@/features/scheduling/constraints/ConstraintRow";
import { ConstraintSection } from "@/features/scheduling/constraints/ConstraintSection";
import { constraintSectionsOf } from "@/features/scheduling/constraints/constraintSections";
import { categoryIconOf } from "@/features/scheduling/constraints/constraintTypeLooks";
import { needsAttention } from "@/features/scheduling/constraints/valueProblems";
import { initiallyClosedOf } from "@/features/scheduling/constraints/constraintListView";
import { useSectionFolds } from "@/features/scheduling/departmentSetup/useSectionFolds";
import type { ConstraintOptionsState } from "@/features/scheduling/constraints/useConstraintOptions";
import {
	policyConstraintsQuery,
	policyOptionsQuery,
} from "@/features/scheduling/policy/api";
import { reachChoicesOf, reachValueOf } from "@/features/workspace/unitReach";
import { usePolicyActions } from "@/features/scheduling/policy/usePolicyActions";
import { workspaceQuery } from "@/features/workspace/api";
import { retry } from "@/features/workspace/retry";
import { COMPANY_SCOPE } from "@/features/workspace/scopes";
import { useAccess } from "@/features/workspace/useAccess";

/** The browser-storage key of the policy sections a person closed; it holds section names only. */
const CLOSED_SECTIONS_KEY = "horaion.workPolicySectionsClosed";

export type SchedulingPolicySettingsProps = {
	companyId: string;
	/** A rule named by the URL (`?rule=`), opened for editing once listed. */
	openRuleId?: string;
	/** Drops `?rule=` once the rule it opened is closed. */
	onRuleClosed?: () => void;
};

/**
 * Settings › Work policy (section key `scheduling`): the company's work
 * policy (ADR-0058, ADR-0072), constraints for the whole company or chosen
 * Branches or Departments, in one section per purpose. Each reads as its
 * type's sentence with where it applies and its lock; adding, editing and removing need
 * `scheduling_policy:update` held company-wide, and the list itself
 * `scheduling_policy:read`. The constraint dialog is the department's, with
 * the lock and Applies to offered and only the types a company may set. A
 * rule named by the URL opens for editing as its Edit would, once listed.
 */
export const SchedulingPolicySettings = ({
	companyId,
	openRuleId,
	onRuleClosed,
}: SchedulingPolicySettingsProps): FunctionComponent => {
	const { t } = useTranslation();
	const key = "settings.scheduling.policy";
	const access = useAccess();
	const canRead = access.can("scheduling_policy:read", COMPANY_SCOPE);
	const canUpdate = access.can("scheduling_policy:update", COMPANY_SCOPE);
	const list = useQuery(policyConstraintsQuery(companyId, canRead));
	const { data: workspace } = useQuery({ ...workspaceQuery, retry });
	const [chosenDialog, setDialog] = useState<{
		editing?: DepartmentConstraint;
		startAt?: ConstraintCategory;
	} | null>(null);
	const [removing, setRemoving] = useState<DepartmentConstraint | null>(null);
	const [toast, setToast] = useState<{ id: number; message: string }>();
	// Read with the list, and the list waits for it: the rows say who each rule
	// covers, and a rule that always applies never shows Delete, even briefly.
	const offered = useQuery(policyOptionsQuery(companyId, canRead));
	const actions = usePolicyActions(companyId);
	const options: ConstraintOptionsState =
		offered.data === undefined
			? { status: offered.isError ? "error" : "pending" }
			: { status: "ready", options: offered.data };
	const notify = (message: string): void => {
		setToast((previous) => ({ id: (previous?.id ?? 0) + 1, message }));
	};
	// The rule the URL names opens as its Edit would: only for those who may change the policy, once listed.
	const linked =
		canUpdate && openRuleId
			? list.data?.find((constraint) => constraint.constraintId === openRuleId)
			: undefined;
	const dialog = chosenDialog ?? (linked ? { editing: linked } : null);
	const closeDialog = (): void => {
		setDialog(null);
		if (openRuleId) onRuleClosed?.();
	};
	const types = offered.data?.types ?? [];
	// A rule the system adds always applies: it is never deleted.
	const alwaysApplies = (constraint: DepartmentConstraint): boolean =>
		types.some(
			(option) => option.type === constraint.type && option.addedBySystem
		);
	// The sections follow the categories the API lists for the work policy, in its order.
	const laidOut = constraintSectionsOf(
		list.data ?? [],
		typeGroupsOf(types).map((group) => group.category),
		(constraint) => needsAttention(constraint.values),
		false
	);
	// Each section folds from its heading, as on the Constraints tab; a long policy starts with them closed.
	const folds = useSectionFolds(
		CLOSED_SECTIONS_KEY,
		initiallyClosedOf(
			laidOut.sections.map((section) => ({
				key: section.category,
				rowCount: section.rows.length,
				needsAttention: section.rows.some((row) => needsAttention(row.values)),
			}))
		)
	);
	// What a closed section says, as on the Constraints tab: how many it holds and, in the error tone, how many need attention.
	const gistOf = (
		sectionRows: Array<DepartmentConstraint>
	): FunctionComponent => {
		const attention = sectionRows.filter((row) =>
			needsAttention(row.values)
		).length;
		return (
			<>
				{t("scheduling.constraintsTab.sectionGist", {
					count: sectionRows.length,
				})}
				{attention > 0 && (
					<span className="font-semibold text-error-700">
						{" · "}
						{t("scheduling.constraintsTab.gistAttention", {
							count: attention,
						})}
					</span>
				)}
			</>
		);
	};
	const forbidden =
		!canRead ||
		(list.error instanceof ApiProblemError && list.error.status === 403);
	const failed = list.isError || offered.isError;
	const problem = forbidden
		? t(`${key}.hidden`)
		: failed
			? t(`${key}.failed`)
			: list.data === undefined || offered.data === undefined
				? t(`${key}.loading`)
				: undefined;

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
					<p className="mt-2 text-sm text-neutral-800">
						<Trans
							i18nKey={`${key}.termsLink`}
							components={[
								<Button
									key="employment"
									search={{ section: "employment" }}
									to="/settings"
									variant="textlink"
								/>,
							]}
						/>
					</p>
				</div>
				{canUpdate && (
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
					data-alert={failed && !forbidden ? true : undefined}
					role={failed && !forbidden ? "alert" : undefined}
				>
					{problem}
				</p>
			) : (
				<div className="mt-8 flex flex-col gap-8">
					{(list.data ?? []).length === 0 ? (
						<p className="text-sm text-neutral-700">{t(`${key}.empty`)}</p>
					) : (
						<div className="flex justify-end gap-6">
							<Button
								variant="textlink"
								onClick={() => {
									folds.closeAll(
										laidOut.sections.map((section) => section.category)
									);
								}}
							>
								{t("scheduling.constraintsTab.collapseAll")}
							</Button>
							<Button variant="textlink" onClick={folds.openAll}>
								{t("scheduling.constraintsTab.expandAll")}
							</Button>
						</div>
					)}
					{laidOut.sections.map((section) => (
						<ConstraintSection
							key={section.category}
							count={section.rows.length}
							emptyText={t("scheduling.constraintsTab.sectionEmpty")}
							icon={categoryIconOf(section.category)}
							title={t(`scheduling.constraints.categories.${section.category}`)}
							add={
								canUpdate
									? {
											label: t("scheduling.constraintsTab.addInSection"),
											onAdd: (): void => {
												setDialog({ startAt: section.category });
											},
										}
									: undefined
							}
							collapse={{
								open: folds.isOpen(section.category),
								onToggle: (): void => {
									folds.toggle(section.category);
								},
								gist: gistOf(section.rows),
							}}
							description={t(
								`scheduling.constraints.categoryDescriptions.${section.category}`
							)}
						>
							{section.rows.map((constraint) => (
								<ConstraintRow
									key={constraint.constraintId}
									constraint={constraint}
									needsAttention={needsAttention(constraint.values)}
									types={types}
									onDelete={
										canUpdate && !alwaysApplies(constraint)
											? (): void => {
													setRemoving(constraint);
												}
											: undefined
									}
									onEdit={
										canUpdate
											? (): void => {
													setDialog({ editing: constraint });
												}
											: undefined
									}
								/>
							))}
						</ConstraintSection>
					))}
				</div>
			)}
			{dialog && (
				<ConstraintDialog
					withLock
					editing={dialog.editing}
					options={options}
					startAt={dialog.startAt}
					reach={{
						choices: workspace
							? reachChoicesOf(workspace, companyId, "scheduling_policy:update")
							: { branches: [], departments: [] },
						initial: reachValueOf(dialog.editing),
					}}
					onClose={closeDialog}
					onSave={async ({
						lock,
						appliesToBranchIds,
						appliesToDepartmentIds,
						...constraint
					}) => {
						const editing = dialog.editing;
						const body = {
							...constraint,
							lock: lock as PolicyLock,
							appliesToBranchIds: appliesToBranchIds ?? [],
							appliesToDepartmentIds: appliesToDepartmentIds ?? [],
						};
						await (editing
							? actions.updateConstraint.mutateAsync({
									constraintId: editing.constraintId,
									body,
								})
							: actions.createConstraint.mutateAsync(body));
						notify(t(editing ? `${key}.saved` : `${key}.added`));
					}}
				/>
			)}
			{removing && (
				<ConfirmDialog
					cancelLabel={t(`${key}.cancel`)}
					confirmLabel={t(`${key}.deleteConfirm`)}
					description={t(`${key}.deleteDescription`)}
					submitting={actions.deleteConstraint.isPending}
					title={t(`${key}.deleteTitle`, { name: removing.name })}
					tone="danger"
					error={
						actions.deleteConstraint.error
							? mapRefusal(actions.deleteConstraint.error, {
									alerts: {
										"404 CONSTRAINT_NOT_FOUND": t(
											"scheduling.constraints.dialog.gone"
										),
									},
									forbidden: t(`${key}.deleteForbidden`),
									failed: t(`${key}.deleteFailed`),
								}).message
							: undefined
					}
					onClose={() => {
						actions.deleteConstraint.reset();
						setRemoving(null);
					}}
					onConfirm={() => {
						actions.deleteConstraint.mutate(removing.constraintId, {
							onSuccess: () => {
								setRemoving(null);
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
