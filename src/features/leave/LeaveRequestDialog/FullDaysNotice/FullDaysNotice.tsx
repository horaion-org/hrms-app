import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { Callout } from "@/components/ui/Callout";
import { fullDaysText } from "@/features/leave/fullDays";
import type { FullDay } from "@/features/leave/leaveHeadcountLimitDays";

export type FullDaysNoticeProps = {
	/** The full days among the chosen ones. */
	days: ReadonlyArray<FullDay>;
	/**
	 * What applying for them does: it would be refused, it goes to the manager
	 * to approve, or, for someone else, nothing the reader must be told.
	 */
	outcome: "REFUSED" | "WARNED" | "FOR_SOMEONE_ELSE";
};

/** Which chosen days are full, and what the reader can do; nothing at all when none is. */
export const FullDaysNotice = ({
	days,
	outcome,
}: FullDaysNoticeProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	if (days.length === 0) return null;
	const fullDays = fullDaysText(days, t, formattingLocale(i18n));
	if (outcome === "REFUSED")
		return (
			<Callout role="alert" tone="error">
				{fullDays} {t("leave.fullDays.pickOthers")}
			</Callout>
		);
	return (
		<Callout tone="warning">
			{fullDays}
			{outcome === "WARNED" && ` ${t("leave.fullDays.canStillApply")}`}
		</Callout>
	);
};
