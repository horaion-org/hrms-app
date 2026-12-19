import { useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import type { DepartmentPath } from "@/common/companyPath";
import { matchesSearch } from "@/common/matchesSearch";
import type { FunctionComponent } from "@/common/types";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useBreakLaw } from "@/features/advisories/useBreakLaw";
import { placeOf } from "@/features/organisation/assignmentTargets";
import { ListToolbar } from "@/features/organisation/ListToolbar";
import { constraintsQuery } from "@/features/scheduling/constraints/api";
import {
	capacityProblemOf,
	type CapacityProblem,
} from "@/features/scheduling/constraints/capacityProblems";
import { useJobTitleHolders } from "@/features/scheduling/constraints/useJobTitleHolders";
import { useConstraintsInUnits } from "@/features/scheduling/constraints/useConstraintsInUnits";
import { departmentUnitOf } from "@/features/scheduling/departmentSetup/departmentUnit";
import { ReadinessCallout } from "@/features/scheduling/readiness/ReadinessCallout";
import type { ReturnLink } from "@/features/scheduling/readiness/readinessCopy";
import { useSchedulingReadiness } from "@/features/scheduling/readiness/useSchedulingReadiness";
import { initialDepartmentOf } from "@/features/scheduling/departmentSetup/setupDepartment";
import {
	constraintsNamingShift,
	deleteCopy,
	editNote,
} from "@/features/scheduling/setupReach";
import {
	groupsOf,
	type DepartmentShift,
	type ShiftBody,
} from "@/features/scheduling/shifts/api";
import { ShiftDialog } from "@/features/scheduling/shifts/ShiftDialog";
import { deleteShiftRefusal } from "@/features/scheduling/shifts/shiftRefusal";
import {
	ShiftTable,
	type ShiftTableNeeds,
} from "@/features/scheduling/shifts/ShiftTable";
import {
	staffingNeedsByShift,
	type ShiftNeed,
} from "@/features/scheduling/shifts/staffingNeeds";
import { useShiftActions } from "@/features/scheduling/shifts/useShiftActions";
import { useShiftRoleOptions } from "@/features/scheduling/shifts/useShiftRoleOptions";
import { useShiftsInUnits } from "@/features/scheduling/shifts/useShiftsInUnits";
import { useDraftCount } from "@/features/scheduling/departmentSetup/useDraftCount";
import { workspaceQuery } from "@/features/workspace/api";
import { DepartmentFilter } from "@/features/workspace/DepartmentFilter";
import { departmentChips } from "@/features/workspace/filterChips";
import type { PermissionKey } from "@/features/workspace/permissionKeys";
import { retry } from "@/features/workspace/retry";
import { departmentScope } from "@/features/workspace/scopes";
import { departmentChoices } from "@/features/workspace/unitChoices";
import {
	offersDepartmentChoice,
	selectedUnits,
	type ResolvedUnitSelection,
} from "@/features/workspace/unitSelection";
import { useAccess } from "@/features/workspace/useAccess";

const CREATE_KEYS: ReadonlyArray<PermissionKey> = ["shift:create"];
/** A dialog's department is one the person may add shifts to, or change them in. */
const DIALOG_KEYS: ReadonlyArray<PermissionKey> = [
	"shift:create",
	"shift:update",
];

/** What the list says instead of its rows while they load, are refused or failed. */
const LIST_STATUS_COPY = {
	pending: "scheduling.shifts.loading",
	hidden: "scheduling.shifts.hidden",
	error: "scheduling.shifts.failed",
} as const;

/** The add dialog with the department chosen so far, or the edit dialog with its shift. */
type DialogState =
	| { kind: "add"; departmentId: string }
	| { kind: "edit"; shift: DepartmentShift };

/** The route a shift's own department names. */
const unitOf = (shift: DepartmentShift): DepartmentPath => ({
	branchId: shift.branchId,
	departmentId: shift.departmentId,
});

const matches = (shift: DepartmentShift, search: string): boolean =>
	matchesSearch(shift.name, search) ||
	matchesSearch(shift.departmentName, search);

export type ShiftsTabProps = {
	companyId: string;
	/** The header's Branch and the Department chosen in the Filters. */
	units: ResolvedUnitSelection;
	/** Writes the chosen Department to the URL; undefined for every Department. */
	onDepartmentChange: (department: string | undefined) => void;
	/** The way back into the wizard, when the wizard sent the person here to set a department up. */
	returnTo?: ReturnLink;
	/** A shift named by the URL (`?shift=`), opened for editing once listed. */
	openShiftId?: string;
	/** Drops `?shift=` once the shift it opened is closed. */
	onShiftClosed?: () => void;
};

/**
 * The live shifts of the departments in the header's Branch, narrowed to
 * one from the Filters, as Job titles lists its titles: add, edit and delete
 * where the person's keys allow, each dialog saying what the change reaches.
 * A shift named by the URL opens for editing as its Edit would, once listed.
 */
export const ShiftsTab = ({
	companyId,
	units,
	onDepartmentChange,
	returnTo,
	openShiftId,
	onShiftClosed,
}: ShiftsTabProps): FunctionComponent => {
	const { t } = useTranslation();
	const key = "scheduling.shiftsTab";
	const access = useAccess();
	const canCreate = access.canAnywhere("shift:create");
	// Edit and Delete each follow their own key at the row's department.
	const canEdit = useCallback(
		(shift: DepartmentShift): boolean =>
			access.can("shift:update", departmentScope(shift.departmentId)),
		[access]
	);
	const canDelete = useCallback(
		(shift: DepartmentShift): boolean =>
			access.can("shift:delete", departmentScope(shift.departmentId)),
		[access]
	);
	const { data: workspace } = useQuery({ ...workspaceQuery, retry });
	const list = useShiftsInUnits(companyId, units);
	const readiness = useSchedulingReadiness(companyId, selectedUnits(units));
	const actions = useShiftActions(companyId);
	const [search, setSearch] = useState("");
	const [chosenDialog, setDialog] = useState<DialogState>();
	const [deleting, setDeleting] = useState<DepartmentShift>();
	// The shift the URL names opens as its Edit would: where the person may edit it, once listed.
	const linked =
		openShiftId && list.status === "ready"
			? list.items.find(
					(shift) => shift.shiftId === openShiftId && canEdit(shift)
				)
			: undefined;
	const dialog: DialogState | undefined =
		chosenDialog ?? (linked ? { kind: "edit", shift: linked } : undefined);
	const closeDialog = (): void => {
		setDialog(undefined);
		if (openShiftId) onShiftClosed?.();
	};

	const rows =
		list.status === "ready"
			? list.items.filter((shift) => matches(shift, search))
			: [];
	// What the staffing constraints ask of each shift, where constraints may be read; why one can never be met,
	// where job titles may be read. Without either the column or the warning is left out.
	const constraints = useConstraintsInUnits(companyId, units);
	const holders = useJobTitleHolders(companyId, units);
	// A need's warning reads its own live constraint, found by id, against who holds its job titles now.
	const capacityOf = (need: ShiftNeed): CapacityProblem | undefined => {
		const constraint =
			constraints.status === "ready"
				? constraints.items.find(
						(each) => each.constraintId === need.constraintId
					)
				: undefined;
		return constraint && holders && capacityProblemOf(constraint, holders);
	};
	const needs: ShiftTableNeeds | undefined =
		constraints.status === "ready"
			? {
					byShift: staffingNeedsByShift(constraints.items),
					capacityOf: holders ? capacityOf : undefined,
				}
			: undefined;
	// The Branch is the header's scope; the Department is the one filter.
	const chips = departmentChips(
		units,
		() => {
			onDepartmentChange(undefined);
		},
		t
	);

	// The add dialog offers the active departments of the header's Branch where the person may add shifts.
	const addChoices = workspace
		? departmentChoices(workspace, companyId, CREATE_KEYS, {
				activeOnly: true,
			}).filter(
				(choice) =>
					units.branch === undefined ||
					choice.branchId === units.branch.branchId
			)
		: [];
	const dialogDepartmentId =
		dialog?.kind === "add" ? dialog.departmentId : dialog?.shift.departmentId;
	const dialogUnit =
		workspace && dialogDepartmentId
			? departmentUnitOf(workspace, companyId, DIALOG_KEYS, dialogDepartmentId)
			: undefined;
	const roles = useShiftRoleOptions(companyId, dialogUnit);
	// The law on breaks, read only while the dialog is open, for its note under the break.
	const breakLaw = useBreakLaw(companyId, dialog !== undefined);
	const dialogGroups = groupsOf(
		list.status === "ready"
			? list.items.filter((shift) => shift.departmentId === dialogDepartmentId)
			: []
	);

	// Edit and delete say how many drafts tick the shift, where schedules may be read.
	const reached = dialog?.kind === "edit" ? dialog.shift : deleting;
	const draftCount = useDraftCount(
		companyId,
		reached && unitOf(reached),
		reached && { kind: "shift", id: reached.shiftId }
	);
	// Edit and delete also say how many of the department's constraints name the shift, where they may be read.
	const readsConstraints =
		reached !== undefined &&
		access.can("constraint:read", departmentScope(reached.departmentId));
	const departmentConstraints = useQuery(
		constraintsQuery(companyId, reached && unitOf(reached), readsConstraints)
	);
	const namedBy =
		reached && departmentConstraints.data
			? constraintsNamingShift(departmentConstraints.data, reached.shiftId)
			: undefined;

	const saveShift = async (body: ShiftBody): Promise<void> => {
		if (dialog?.kind === "edit") {
			await actions.updateShift.mutateAsync({
				unit: unitOf(dialog.shift),
				shiftId: dialog.shift.shiftId,
				// The dialog has no post field: a shift that staffs a site post keeps its post.
				body: { ...body, postId: dialog.shift.postId },
			});
			return;
		}
		if (!dialogUnit) return;
		await actions.createShift.mutateAsync({ unit: dialogUnit, body });
	};
	const closeDelete = (): void => {
		actions.deleteShift.reset();
		setDeleting(undefined);
	};

	return (
		<>
			<p className="mt-6 text-sm text-neutral-800">
				{units.department
					? t(`${key}.descriptionOne`, { department: units.department.name })
					: t(`${key}.descriptionAll`)}
			</p>
			<ListToolbar
				chips={chips}
				className="mt-6"
				createLabel={t("scheduling.shifts.add")}
				search={search}
				searchLabel={t(`${key}.search`)}
				filterFields={
					offersDepartmentChoice(units) && (
						<DepartmentFilter selection={units} onChange={onDepartmentChange} />
					)
				}
				onSearchChange={setSearch}
				onClearFilters={() => {
					onDepartmentChange(undefined);
				}}
				onCreate={
					canCreate
						? (): void => {
								setDialog({
									kind: "add",
									departmentId: initialDepartmentOf(
										addChoices,
										units.department?.departmentId
									),
								});
							}
						: undefined
				}
			/>
			{readiness.status === "ready" && (
				<ReadinessCallout
					className="mt-6"
					department={units.department}
					returnTo={returnTo}
					rows={readiness.rows}
					view="shifts"
					onChooseDepartment={onDepartmentChange}
				/>
			)}
			{list.status === "ready" ? (
				<ShiftTable
					canDelete={canDelete}
					canEdit={canEdit}
					className="mt-8"
					needs={needs}
					shifts={rows}
					showBranch={!units.branch}
					showDepartment={!units.department}
					emptyState={
						search.trim() ? t(`${key}.noMatch`) : t(`${key}.emptyGuide`)
					}
					onDelete={setDeleting}
					onEdit={(shift) => {
						setDialog({ kind: "edit", shift });
					}}
				/>
			) : (
				<p
					className="mt-8 text-sm text-neutral-700"
					role={list.status === "error" ? "alert" : "status"}
				>
					{t(LIST_STATUS_COPY[list.status])}
				</p>
			)}
			{dialog && (
				<ShiftDialog
					key={dialog.kind === "edit" ? dialog.shift.shiftId : "add"}
					breakLaw={breakLaw}
					editing={dialog.kind === "edit" ? dialog.shift : undefined}
					groups={dialogGroups}
					roles={roles}
					department={
						dialog.kind === "edit"
							? {
									kind: "fixed",
									departmentId: dialog.shift.departmentId,
									label: placeOf(dialog.shift, t),
								}
							: {
									kind: "choose",
									companyId,
									branchId: units.branch?.branchId,
									keys: CREATE_KEYS,
									value: dialog.departmentId,
									onChange: (departmentId): void => {
										setDialog({ kind: "add", departmentId });
									},
								}
					}
					impactNote={
						dialog.kind === "edit"
							? [
									editNote(t, "shift", dialog.shift.departmentName, draftCount),
									...(namedBy
										? [
												t("scheduling.reach.namedByConstraintsOnEdit", {
													count: namedBy,
												}),
											]
										: []),
								].join(" ")
							: undefined
					}
					onClose={closeDialog}
					onSave={saveShift}
				/>
			)}
			{deleting && (
				<ConfirmDialog
					{...deleteCopy(
						t,
						"shift",
						deleting.name,
						deleting.departmentName,
						draftCount,
						namedBy
					)}
					cancelLabel={t("scheduling.reach.cancel")}
					confirmDisabled={readsConstraints && departmentConstraints.isPending}
					submitting={actions.deleteShift.isPending}
					tone="danger"
					error={
						actions.deleteShift.error
							? deleteShiftRefusal(actions.deleteShift.error, t)
							: undefined
					}
					onClose={closeDelete}
					onConfirm={() => {
						actions.deleteShift.mutate(
							{ unit: unitOf(deleting), shiftId: deleting.shiftId },
							{ onSuccess: closeDelete }
						);
					}}
				/>
			)}
		</>
	);
};
