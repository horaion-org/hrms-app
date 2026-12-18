import { Link, type LinkProps } from "@tanstack/react-router";
import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { FunctionComponent } from "@/common/types";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { AdvisoryComparison } from "@/features/advisories/api";
import {
	comparisonActionOf,
	comparisonLawOf,
	comparisonNameOf,
	comparisonPlaceOf,
	comparisonYoursOf,
} from "@/features/advisories/advisoryScreen";
import {
	AdvisoryDecisionActions,
	type Decide,
} from "@/features/advisories/AdvisoryDecisionActions";

/** How each status reads at a glance, as a related rule's relation does; a status a newer API adds shows no mark. */
const STATUS_TONES = {
	MATCHES: "success",
	DIFFERS: "warning",
	NOT_SET: "neutral",
} as const satisfies Record<
	Exclude<AdvisoryComparison["status"], "UNKNOWN">,
	BadgeTone
>;

/** The rule, yours and the law's, in the same columns on every line and in the headings. */
const COLUMNS =
	"grid grid-cols-[minmax(0,1fr)_5rem_7rem] items-start gap-x-3 text-sm";

/** A compact line's whole line is its link, outlined when focused, as Home's tiles are. */
const LINE_LINK_CLASSES = `${COLUMNS} rounded-md py-3 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-blue-500`;

export type AdvisoryComparisonListProps = {
	/** In the API's order; the page leaves out decided ones. */
	comparisons: ReadonlyArray<AdvisoryComparison>;
	/** Absent without `advisory:run`. */
	decide?: Decide;
};

/**
 * Your rules, compared with the law by code, under one row of column
 * headings (Yours, Law). A match is one compact line: the rule's name, its
 * figure and the Matches mark, and the whole line opens the rule. A rule the
 * company has not set is the same: Not set, the law's figure, and the line
 * opens the work policy. A rule that differs keeps where it lives, both
 * figures, the Differs mark and the fix, with a menu to decide it as not
 * applicable or for later. Each figure carries its column's name for
 * screen readers, so the headings are read once.
 */
export const AdvisoryComparisonList = ({
	comparisons,
	decide,
}: AdvisoryComparisonListProps): FunctionComponent => {
	const { t } = useTranslation();
	const headingId = useId();
	const statusMark = (comparison: AdvisoryComparison): ReactNode =>
		comparison.status !== "UNKNOWN" && (
			<Badge tone={STATUS_TONES[comparison.status]}>
				{t(`advisories.comparisons.statuses.${comparison.status}`)}
			</Badge>
		);
	const figure = (column: string, value: ReactNode): FunctionComponent => (
		<span className="block font-semibold break-words text-neutral-900">
			<span className="sr-only">{column} </span>
			{value}
		</span>
	);
	const yoursColumn = t("advisories.comparisons.yours");
	const lawColumn = t("advisories.comparisons.lawLabel");

	return (
		<section aria-labelledby={headingId}>
			<h2 className="text-lg font-semibold text-neutral-900" id={headingId}>
				{t("advisories.comparisons.title")}
			</h2>
			{/* Read once on screen; each figure names its column for screen readers. */}
			<div aria-hidden="true" className={`${COLUMNS} mt-2 text-neutral-700`}>
				<span />
				<span>{yoursColumn}</span>
				<span>{lawColumn}</span>
			</div>
			<ul className="flex flex-col divide-y divide-neutral-300">
				{comparisons.map((comparison) => {
					const name = comparisonNameOf(comparison, t);
					const action = comparisonActionOf(comparison, t);
					if (
						comparison.status === "MATCHES" ||
						comparison.status === "NOT_SET"
					) {
						// Typed as `Button` types its link, so a rule on either screen fits.
						const link: LinkProps | undefined =
							action?.kind === "line" ? action.link : undefined;
						const matches = comparison.status === "MATCHES";
						const line = (
							<>
								<span className="font-semibold break-words text-neutral-900">
									{name}
								</span>
								{matches ? (
									figure(yoursColumn, comparisonYoursOf(comparison, t))
								) : (
									<span>{statusMark(comparison)}</span>
								)}
								{matches ? (
									<span>{statusMark(comparison)}</span>
								) : (
									figure(lawColumn, comparisonLawOf(comparison, t))
								)}
							</>
						);
						return (
							<li key={comparison.key}>
								{link && action ? (
									<Link
										{...link}
										aria-label={action.label}
										className={LINE_LINK_CLASSES}
									>
										{line}
									</Link>
								) : (
									<div className={`${COLUMNS} py-3`}>{line}</div>
								)}
							</li>
						);
					}
					const place = comparisonPlaceOf(comparison, t);
					return (
						<li key={comparison.key} className="flex flex-col gap-2 py-3">
							<div className={COLUMNS}>
								<p className="min-w-0 break-words">
									<span className="block font-semibold text-neutral-900">
										{name}
									</span>
									{place !== undefined && (
										<span className="block text-neutral-700">{place}</span>
									)}
								</p>
								{figure(yoursColumn, comparisonYoursOf(comparison, t))}
								{figure(lawColumn, comparisonLawOf(comparison, t))}
							</div>
							{/* From desktop up, right under the figures; on a phone, wrapped under the name. */}
							<div className="flex flex-wrap items-center gap-3 lg:justify-end">
								{statusMark(comparison)}
								{action?.kind === "fix" && (
									<Button {...action.link} size="sm" variant="secondary">
										{action.label}
									</Button>
								)}
								{decide && comparison.status === "DIFFERS" && (
									<AdvisoryDecisionActions
										decide={decide}
										name={name}
										subjectKey={comparison.subjectKey}
									/>
								)}
							</div>
						</li>
					);
				})}
			</ul>
		</section>
	);
};
