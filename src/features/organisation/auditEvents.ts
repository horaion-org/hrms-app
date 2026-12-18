import { z } from "zod";
import { apiRequest, fetchList } from "@/common/api-client";
import { companyPath } from "@/common/companyPath";
import type { ListPage } from "@/common/schemas";

const auditEventSchema = z.object({
	auditEventId: z.string(),
	action: z.string(),
	entityType: z.string(),
	entityId: z.string().nullable(),
	entityName: z.string().nullable(),
	actorDisplayName: z.string().nullable(),
	occurredAt: z.iso.datetime({ offset: true }),
});

export type AuditEvent = z.infer<typeof auditEventSchema>;

const auditEventPageSchema = z.object({ content: z.array(auditEventSchema) });

/**
 * The audit entity types the Organisation Module reports on; `Company`
 * carries a workspace rename, `Skill` a change to the skill catalogue or a
 * bulk assignment, and `OrganisationImportJob` an organisation import's
 * summary.
 */
export const ORGANISATION_ENTITY_TYPES = [
	"Company",
	"Branch",
	"Department",
	"AccessRole",
	"JobTitle",
	"Skill",
	"OrganisationImportJob",
] as const;

/** The newest successful Organisation changes, newest first. */
export const fetchRecentActivity = async (
	companyId: string,
	size: number
): Promise<Array<AuditEvent>> => {
	const query = new URLSearchParams({ size: String(size) });
	for (const type of ORGANISATION_ENTITY_TYPES)
		query.append("entityType", type);
	return (
		await apiRequest(
			`${companyPath(companyId)}/audit-events?${query.toString()}`,
			auditEventPageSchema
		)
	).content;
};

/**
 * One page of the company's activity, newest first, limited to
 * `entityTypes` when given (every type otherwise); `page` counts from 1, as
 * people do.
 */
export const fetchActivityPage = (
	companyId: string,
	{
		page,
		size,
		entityTypes,
	}: { page: number; size: number; entityTypes?: ReadonlyArray<string> },
	signal?: AbortSignal
): Promise<ListPage<AuditEvent>> => {
	// The API counts pages from 0.
	const query = new URLSearchParams({
		page: String(page - 1),
		size: String(size),
	});
	for (const type of entityTypes ?? []) query.append("entityType", type);
	return fetchList(
		`${companyPath(companyId)}/audit-events?${query.toString()}`,
		auditEventSchema,
		signal
	);
};
