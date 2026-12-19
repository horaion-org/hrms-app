import type { TFunction } from "i18next";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { DataTableColumn } from "@/components/ui/DataTable";
import { EditIcon } from "@/components/ui/Icon";
import type { DepartmentShift } from "@/features/scheduling/shifts/api";
import type { Post, PostCoverage } from "@/features/sites/api";
import { coverageText } from "@/features/sites/coverage";
import { postStaffing } from "@/features/sites/coverageWords";
import { siteStatusBadge } from "@/features/sites/siteColumns";

const key = "organisation.sites.posts";

/** A post's staffing over the next 7 days as a Badge; "—" before the read answers. */
const staffingBadge = (
	coverage: PostCoverage | undefined,
	t: TFunction
): ReactNode => {
	if (!coverage) return t(`${key}.none`);
	const staffing = postStaffing(coverage);
	if (staffing.kind === "staffed")
		return <Badge tone="success">{t(`${key}.staffed`)}</Badge>;
	if (staffing.kind === "open")
		return (
			<Badge tone="warning">
				{t(`${key}.open`, { count: staffing.count })}
			</Badge>
		);
	return <Badge>{t(`${key}.notRostered`)}</Badge>;
};

/**
 * A site's posts table: code, name, type, what its shifts cover, officers
 * per shift, minimum grade, required skills, status, staffing over the next
 * 7 days, and Edit when `canEdit`. `shiftsByPost` holds each post's live
 * shifts by post id, `coverageByPost` its staffing.
 */
export const postColumns = (
	t: TFunction,
	shiftsByPost: Readonly<Record<string, ReadonlyArray<DepartmentShift>>>,
	coverageByPost: Readonly<Record<string, PostCoverage>>,
	canEdit: boolean,
	onEdit: (post: Post) => void
): Array<DataTableColumn<Post>> => [
	{
		id: "code",
		header: t(`${key}.code`),
		cell: (post) => post.code,
		headerClassName: "w-30",
	},
	{ id: "name", header: t(`${key}.name`), cell: (post) => post.name },
	{
		id: "type",
		header: t(`${key}.type`),
		cell: (post) => <Badge>{post.postType}</Badge>,
		hideBelow: "md",
	},
	{
		id: "coverage",
		header: t(`${key}.coverage`),
		cell: (post) => coverageText(shiftsByPost[post.postId] ?? [], t),
		hideBelow: "sm",
	},
	{
		id: "perShift",
		header: t(`${key}.perShift`),
		cell: (post) => post.officersPerShift,
		headerClassName: "w-20",
		hideBelow: "sm",
	},
	{
		id: "minimumGrade",
		header: t(`${key}.minimumGrade`),
		cell: (post) => post.minimumGrade?.code ?? t(`${key}.none`),
		hideBelow: "md",
	},
	{
		id: "requirements",
		header: t(`${key}.requirements`),
		cell: (post) =>
			post.requiredSkills.length > 0
				? post.requiredSkills.map((skill) => skill.name).join(", ")
				: t(`${key}.none`),
		hideBelow: "2xl",
	},
	{
		id: "status",
		header: t("organisation.list.status"),
		cell: (post) => siteStatusBadge(post.status, t),
		headerClassName: "w-30",
		hideBelow: "sm",
	},
	{
		id: "nextWeek",
		header: t(`${key}.nextWeek`),
		cell: (post) => staffingBadge(coverageByPost[post.postId], t),
	},
	{
		id: "actions",
		header: t("organisation.list.actions"),
		cell: (post) => (
			<Button
				aria-label={t("organisation.list.edit", { name: post.name })}
				disabled={!canEdit}
				variant="icon"
				onClick={() => {
					onEdit(post);
				}}
			>
				<EditIcon />
			</Button>
		),
		headerClassName: "w-20",
		pin: "end",
	},
];
