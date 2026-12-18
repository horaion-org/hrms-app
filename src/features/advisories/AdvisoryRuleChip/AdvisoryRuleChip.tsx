import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { AdvisoryRelatedRule } from "@/features/advisories/api";
import { ruleLabelOf, ruleLink } from "@/features/advisories/advisoryScreen";

/** How each relation reads at a glance; a relation a newer API adds shows no mark. */
const RELATION_TONES = {
	DIFFERS: "warning",
	MATCHES: "success",
	RELATED: "neutral",
} as const satisfies Record<
	Exclude<AdvisoryRelatedRule["relation"], "UNKNOWN">,
	BadgeTone
>;

export type AdvisoryRuleChipProps = {
	rule: AdvisoryRelatedRule;
};

/**
 * One company rule an advisory relates to: where it lives and its name, as
 * a link that opens the rule on its own screen, and whether it differs from
 * the regulation, matches it or is only related. A rule that no longer
 * exists says so, with no link. The name is the company's own text, shown
 * as plain text.
 */
export const AdvisoryRuleChip = ({
	rule,
}: AdvisoryRuleChipProps): FunctionComponent => {
	const { t } = useTranslation();
	const label = ruleLabelOf(rule, t);
	const link = ruleLink(rule);
	return (
		<span className="inline-flex max-w-full items-center gap-2 rounded-md border border-neutral-400 px-2 py-1 text-sm text-neutral-900">
			{link ? (
				<Button {...link} className="min-w-0 truncate" variant="textlink">
					{label}
				</Button>
			) : (
				<span className="min-w-0 truncate">{label}</span>
			)}
			{rule.relation !== "UNKNOWN" && (
				<Badge compact tone={RELATION_TONES[rule.relation]}>
					{t(`advisories.rule.relations.${rule.relation}`)}
				</Badge>
			)}
		</span>
	);
};
