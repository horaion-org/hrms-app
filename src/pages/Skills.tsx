import { useQuery } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { useCallback, useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import { mapRefusal } from "@/common/refusal";
import type { FunctionComponent } from "@/common/types";
import { todayDate } from "@/components/forms/Calendar";
import { FormRow, formRowIds } from "@/components/forms/FormRow";
import { Select } from "@/components/forms/Select";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable } from "@/components/ui/DataTable";
import { OverflowMenuItem } from "@/components/ui/OverflowMenu";
import { PageToolbar } from "@/components/ui/PageToolbar";
import { Tab, TabList, TabPanel, TabPanels, Tabs } from "@/components/ui/Tabs";
import { Toast } from "@/components/ui/Toast";
import { ListToolbar } from "@/features/organisation/ListToolbar";
import {
	describeList,
	isStatusFilter,
	statusFilterChips,
	statusFilterOptions,
	type StatusFilter,
} from "@/features/organisation/listColumns";
import { CLEARANCE_WINDOWS, type SkillOverview } from "@/features/skills/api";
import { clearanceColumns } from "@/features/skills/clearanceColumns";
import { BulkAssignSkillDialog } from "@/features/skills/BulkAssignSkillDialog";
import { bulkAssignSummary } from "@/features/skills/skillRules";
import { skillColumns } from "@/features/skills/skillColumns";
import {
	requirementBody,
	requirementValueOf,
} from "@/features/skills/skillRequirement";
import { SkillSettingsDialog } from "@/features/skills/SkillSettingsDialog";
import {
	useDeleteSkill,
	useSkillCategories,
	useSkillOverview,
	useUpdateSkill,
} from "@/features/skills/useSkillCatalogue";
import { useClearance } from "@/features/skills/useClearance";
import { workspaceQuery } from "@/features/workspace/api";
import { filterChip } from "@/features/workspace/filterChips";
import { retry } from "@/features/workspace/retry";
import { COMPANY_SCOPE } from "@/features/workspace/scopes";
import { departmentChoices } from "@/features/workspace/unitChoices";
import { useAccess } from "@/features/workspace/useAccess";
import { useCurrentCompanyId } from "@/features/workspace/useCurrentCompany";
import { ListProblem } from "@/features/organisation/ListProblem";

/** The option value standing for every category; never a real one. */
const ALL_CATEGORIES = "";
/** The option value standing for every Department; never a real id. */
const ALL_DEPARTMENTS = "";
/** The Clearance tab's place, after the catalogue. */
const CLEARANCE_TAB = 1;
const CLEARANCE_KEYS = ["member_profile:read"] as const;
const clearanceKey = "organisation.skills.clearance";

/** What a confirm about one row asks; deleting a held skill says how many lose it. */
type RowAction = { kind: "status" | "delete"; skill: SkillOverview };

const confirmCopy = (
	{ kind, skill }: RowAction,
	t: TFunction
): { title: string; description: string; confirmLabel: string } => {
	const key = "organisation.skills";
	if (kind === "delete")
		return {
			title: t(`${key}.delete.title`, { name: skill.name }),
			description:
				skill.holders > 0
					? t(`${key}.delete.descriptionHeld`, {
							count: skill.holders,
							name: skill.name,
						})
					: t(`${key}.delete.description`),
			confirmLabel: t(`${key}.delete.confirm`),
		};
	if (skill.status === "INACTIVE")
		return {
			title: t(`${key}.status.activateTitle`, { name: skill.name }),
			description: t(`${key}.status.activateDescription`),
			confirmLabel: t(`${key}.status.activateConfirm`),
		};
	return {
		title: t(`${key}.status.deactivateTitle`, { name: skill.name }),
		description: t(`${key}.status.deactivateDescription`, {
			count: skill.holders,
		}),
		confirmLabel: t(`${key}.status.deactivateConfirm`),
	};
};

/**
 * The company's skill catalogue: the skills and licences people hold, how
 * they are measured, and how many people hold each, with credentials
 * expiring soon or expired. Search, status and category stay on the page.
 * Managed company-wide under the `skill` keys.
 */
export const Skills = (): FunctionComponent => {
	const companyId = useCurrentCompanyId();
	const { t, i18n } = useTranslation();
	// Dates follow the browser's region of the app's language (en-GB: day first).
	const locale = formattingLocale(i18n);
	const access = useAccess();
	const canCreate = access.can("skill:create", COMPANY_SCOPE);
	const canUpdate = access.can("skill:update", COMPANY_SCOPE);
	const canDelete = access.can("skill:delete", COMPANY_SCOPE);
	// Giving a skill changes people's profiles: the API checks each person against where this is held.
	const canAssign = access.canAnywhere("member_profile:update");
	const canEdit = useCallback(() => canUpdate, [canUpdate]);
	const [creating, setCreating] = useState(false);
	const [editing, setEditing] = useState<SkillOverview>();
	const [action, setAction] = useState<RowAction>();
	const [assigning, setAssigning] = useState<SkillOverview>();
	// What the last bulk assignment did, until its toast is dismissed.
	const [assigned, setAssigned] = useState<{ id: number; text: string }>();
	const [search, setSearch] = useState("");
	const [status, setStatus] = useState<StatusFilter>("all");
	const [category, setCategory] = useState(ALL_CATEGORIES);
	const [today] = useState(() => todayDate(Date.now()));
	const categoryId = useId();
	const list = useSkillOverview(companyId, {
		status: status === "all" ? undefined : status,
		category: category || undefined,
		asOf: today,
	});
	const categories = useSkillCategories(companyId);
	const update = useUpdateSkill(companyId);
	const remove = useDeleteSkill(companyId);
	const closeAction = (): void => {
		update.reset();
		remove.reset();
		setAction(undefined);
	};
	const chips = [
		...statusFilterChips(t, status, () => {
			setStatus("all");
		}),
		...(category
			? [
					filterChip(
						"category",
						t("organisation.skills.category"),
						category,
						() => {
							setCategory(ALL_CATEGORIES);
						},
						t
					),
				]
			: []),
	];
	const view = describeList(
		list,
		search,
		chips.length > 0,
		t("organisation.skills.empty"),
		t
	);
	const columns = useMemo(
		() =>
			skillColumns(
				t,
				locale,
				(skill) => (
					<>
						{canAssign && skill.status === "ACTIVE" && (
							<OverflowMenuItem
								onClick={() => {
									setAssigning(skill);
								}}
							>
								{t("organisation.skills.assign.menuItem")}
							</OverflowMenuItem>
						)}
						<OverflowMenuItem
							disabled={!canUpdate || skill.status === "UNKNOWN"}
							onClick={() => {
								setAction({ kind: "status", skill });
							}}
						>
							{t(
								skill.status === "INACTIVE"
									? "organisation.list.activateItem"
									: "organisation.list.deactivateItem"
							)}
						</OverflowMenuItem>
						<OverflowMenuItem
							disabled={!canDelete}
							onClick={() => {
								setAction({ kind: "delete", skill });
							}}
						>
							{t("organisation.list.deleteItem")}
						</OverflowMenuItem>
					</>
				),
				canEdit,
				setEditing
			),
		[t, locale, canUpdate, canDelete, canEdit, canAssign]
	);
	// The clearance list, read once its tab is open; for anyone who may read people somewhere.
	const canReadClearance = access.canAnywhere("member_profile:read");
	const [tab, setTab] = useState(0);
	const [withinDays, setWithinDays] = useState<number>(CLEARANCE_WINDOWS[0]);
	const [clearanceDepartment, setClearanceDepartment] =
		useState(ALL_DEPARTMENTS);
	const clearance = useClearance(
		companyId,
		{
			withinDays,
			departmentId: clearanceDepartment || undefined,
			page: 0,
		},
		tab === CLEARANCE_TAB
	);
	const workspace = useQuery({ ...workspaceQuery, retry });
	const departments = workspace.data
		? departmentChoices(workspace.data, companyId, CLEARANCE_KEYS)
		: [];
	const clearanceTableColumns = useMemo(
		() => clearanceColumns(t, locale),
		[t, locale]
	);
	const clearanceProblem =
		clearance.status === "hidden"
			? { message: t("organisation.list.forbidden"), alert: false }
			: clearance.status === "error"
				? {
						message: t(`${clearanceKey}.failed`),
						alert: true,
						retry: clearance.retry,
					}
				: undefined;
	const pending = update.isPending || remove.isPending;
	const failure = update.error ?? remove.error;

	return (
		<>
			<h1 className="text-4xl font-medium text-neutral-900">
				{t("organisation.skills.title")}
			</h1>
			<p className="mt-4 text-sm text-neutral-800">
				{t("organisation.skills.subtitle")}
			</p>
			<Tabs className="mt-10" selectedIndex={tab} onChange={setTab}>
				<TabList aria-label={t("organisation.skills.tabs")} className="-ml-1">
					<Tab>{t("organisation.skills.catalogueTab")}</Tab>
					{canReadClearance && (
						<Tab>{t("organisation.skills.clearanceTab")}</Tab>
					)}
				</TabList>
				<TabPanels>
					<TabPanel>
						<ListToolbar
							chips={chips}
							className="mt-6"
							createLabel={t("organisation.skills.create")}
							search={search}
							searchLabel={t("organisation.skills.search")}
							filter={{
								label: t("organisation.list.showing"),
								value: status,
								options: statusFilterOptions(t, t("organisation.skills.all")),
								onChange: (value) => {
									if (isStatusFilter(value)) setStatus(value);
								},
							}}
							filterFields={
								(categories.data?.length ?? 0) > 0 && (
									<FormRow
										htmlFor={categoryId}
										label={t("organisation.skills.category")}
										layout="stacked"
									>
										<Select
											aria-labelledby={formRowIds(categoryId).labelId}
											className="w-full font-semibold"
											value={category}
											options={[
												{
													value: ALL_CATEGORIES,
													label: t("organisation.skills.allCategories"),
												},
												...(categories.data ?? []).map((name) => ({
													value: name,
													label: name,
												})),
											]}
											onChange={setCategory}
										/>
									</FormRow>
								)
							}
							onSearchChange={setSearch}
							onClearFilters={() => {
								setStatus("all");
								setCategory(ALL_CATEGORIES);
							}}
							onCreate={
								canCreate
									? (): void => {
											setCreating(true);
										}
									: undefined
							}
						/>
						{creating && canCreate && (
							<SkillSettingsDialog
								key={companyId}
								companyId={companyId}
								onClose={() => {
									setCreating(false);
								}}
							/>
						)}
						{editing && (
							<SkillSettingsDialog
								key={editing.skillId}
								companyId={companyId}
								editing={editing}
								onClose={() => {
									setEditing(undefined);
								}}
							/>
						)}
						{assigning && (
							<BulkAssignSkillDialog
								key={assigning.skillId}
								companyId={companyId}
								skill={assigning}
								onAssigned={(result) => {
									setAssigned({
										id: Date.now(),
										text: bulkAssignSummary(result, t),
									});
								}}
								onClose={() => {
									setAssigning(undefined);
								}}
							/>
						)}
						{assigned && (
							<Toast
								key={assigned.id}
								onDismiss={() => {
									setAssigned(undefined);
								}}
							>
								{assigned.text}
							</Toast>
						)}
						{action && (
							<ConfirmDialog
								{...confirmCopy(action, t)}
								cancelLabel={t("organisation.list.cancel")}
								submitting={pending}
								tone={action.kind === "delete" ? "danger" : "default"}
								error={
									failure
										? mapRefusal(failure, {
												alerts: {
													"404 SKILL_NOT_FOUND": t(
														"organisation.skills.dialog.gone"
													),
												},
												forbidden: t(
													`organisation.skills.${action.kind}.forbidden`
												),
												stillUpdating: t("organisation.stillUpdatingWrite"),
												failed: t(`organisation.skills.${action.kind}.failed`),
											}).message
										: undefined
								}
								onClose={closeAction}
								onConfirm={() => {
									const { skill } = action;
									if (action.kind === "delete") {
										remove.mutate(skill.skillId, { onSuccess: closeAction });
										return;
									}
									update.mutate(
										{
											skillId: skill.skillId,
											body: {
												name: skill.name,
												category: skill.category,
												description: skill.description,
												proficiencyScale:
													skill.proficiencyScale === "NONE"
														? "NONE"
														: "ONE_TO_TEN",
												tracksExpiry: skill.tracksExpiry,
												validityMonths: skill.validityMonths,
												// The requirement goes back as it is: a status change keeps it.
												...requirementBody(requirementValueOf(skill)),
												status:
													skill.status === "INACTIVE" ? "ACTIVE" : "INACTIVE",
											},
										},
										{ onSuccess: closeAction }
									);
								}}
							/>
						)}
						{view.problem ? (
							<ListProblem problem={view.problem} />
						) : (
							<>
								{view.updating && (
									<p className="mt-8 text-sm text-neutral-700" role="status">
										{view.updating}
									</p>
								)}
								<DataTable
									className="mt-8"
									columns={columns}
									data={view.rows}
									defaultSort={{ id: "name", desc: false }}
									emptyState={view.empty}
									getRowId={(skill) => skill.skillId}
									label={t("organisation.skills.label")}
								/>
								{view.truncated && (
									<p className="mt-4 text-sm text-neutral-700">
										{view.truncated}
									</p>
								)}
							</>
						)}
					</TabPanel>
					{canReadClearance && (
						<TabPanel>
							<PageToolbar
								className="mt-6"
								label={t(`${clearanceKey}.controls`)}
								filters={
									<>
										<Select
											aria-label={t(`${clearanceKey}.window`)}
											className="w-40"
											value={String(withinDays)}
											options={CLEARANCE_WINDOWS.map((days) => ({
												value: String(days),
												label: t(`${clearanceKey}.windowDays`, { count: days }),
											}))}
											onChange={(days) => {
												setWithinDays(Number(days));
											}}
										/>
										{departments.length > 1 && (
											<Select
												aria-label={t(`${clearanceKey}.department`)}
												className="w-60"
												value={clearanceDepartment}
												options={[
													{
														value: ALL_DEPARTMENTS,
														label: t(`${clearanceKey}.allDepartments`),
													},
													...departments.map((department) => ({
														value: department.departmentId,
														label: department.name,
														group: department.branchName,
													})),
												]}
												onChange={setClearanceDepartment}
											/>
										)}
									</>
								}
							/>
							{clearanceProblem ? (
								<ListProblem problem={clearanceProblem} />
							) : (
								<DataTable
									className="mt-8"
									columns={clearanceTableColumns}
									data={clearance.status === "ready" ? clearance.items : []}
									getRowId={(entry) => entry.membershipId}
									label={t(`${clearanceKey}.label`)}
									emptyState={
										clearance.status === "pending"
											? t("organisation.list.loading")
											: t(`${clearanceKey}.empty`)
									}
								/>
							)}
						</TabPanel>
					)}
				</TabPanels>
			</Tabs>
		</>
	);
};
