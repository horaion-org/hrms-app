import type { TFunction } from "i18next";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { DataTableColumn } from "@/components/ui/DataTable";
import { EditIcon } from "@/components/ui/Icon";
import type { DepartmentShift } from "@/features/scheduling/shifts/api";
import type { Post } from "@/features/sites/api";
import { coverageText } from "@/features/sites/coverage";
import { siteStatusBadge } from "@/features/sites/siteColumns";

const key = "organisation.sites.posts";

/**
 * A site's posts table: code, name, type, what its shifts cover, officers
 * per shift, minimum grade, required skills, status, and Edit when
 * `canEdit`. `shiftsByPost` holds each post's live shifts by post id.
 */
export const postColumns = (
	t: TFunction,
	shiftsByPost: Readonly<Record<string, ReadonlyArray<DepartmentShift>>>,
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
		hideBelow: "lg",
	},
	{
		id: "status",
		header: t("organisation.list.status"),
		cell: (post) => siteStatusBadge(post.status, t),
		headerClassName: "w-30",
		hideBelow: "sm",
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
