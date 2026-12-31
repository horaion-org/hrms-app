import { useTranslation } from "react-i18next";
import { formattingLocale } from "@/common/formattingLocale";
import type { FunctionComponent } from "@/common/types";
import { Callout } from "@/components/ui/Callout";
import { fullDaysText } from "@/features/leave/fullDays";
import type { FullDay } from "@/features/leave/leaveHeadcountLimitDays";

export type FullDaysNoticeProps = {
	/** The full days among the chosen ones. */
	days: ReadonlyArray<FullDay>;
};

/** Which chosen days are full, and that others must be picked; nothing at all when none is. */
export const FullDaysNotice = ({
	days,
}: FullDaysNoticeProps): FunctionComponent => {
	const { t, i18n } = useTranslation();
	if (days.length === 0) return null;
	return (
		<Callout role="alert" tone="error">
			{fullDaysText(days, t, formattingLocale(i18n))}{" "}
			{t("leave.fullDays.pickOthers")}
		</Callout>
	);
};
