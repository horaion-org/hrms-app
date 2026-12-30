import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import {
	AdvisoryCheckPanel,
	type AdvisoryCheckPanelProps,
} from "@/features/advisories/AdvisoryCheckPanel";

const QUIET: AdvisoryCheckPanelProps["checkLine"] = {
	result: "NO_CHANGE",
	checkedOn: "2026-12-17",
};

const show = (props: Partial<AdvisoryCheckPanelProps> = {}): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<AdvisoryCheckPanel
				checkLine={QUIET}
				comparedCounts={undefined}
				dailyCheckTime="6:00 AM"
				notice={undefined}
				{...props}
			/>
		</I18nextProvider>
	);
};

describe("AdvisoryCheckPanel", () => {
	it("reads when checks run and what the latest found as one line", () => {
		show();
		expect(
			screen.getByText("Checked daily from 6:00 AM · Dec 17, no changes")
		).toBeVisible();
	});

	it("says only that checks run daily when the API sends no start time", () => {
		show({ dailyCheckTime: undefined });
		expect(
			screen.getByText("Checked daily · Dec 17, no changes")
		).toBeVisible();
	});

	it.each([
		["RUN_STARTED", "Dec 17, changes found, check started"],
		["RUN_ALREADY_OPEN", "Dec 17, check already running"],
		["TOO_MANY_RULES", "Dec 17, too many rules to compare"],
		["NO_REGULATIONS_TO_COMPARE", "Dec 17, no regulations found yet"],
		["RESEARCH_NOT_DONE", "Dec 17, regulations not ready yet"],
		["UNKNOWN", "Dec 17"],
	] as const)("words a %s check", (result, line) => {
		show({ checkLine: { result, checkedOn: "2026-12-17" } });
		expect(
			screen.getByText(`Checked daily from 6:00 AM · ${line}`)
		).toBeVisible();
	});

	it("ends the line with how much was compared, when known", () => {
		show({ comparedCounts: { rules: 14, regulations: 32 } });
		expect(
			screen.getByText(
				"Checked daily from 6:00 AM · Dec 17, no changes · 14 rules checked against 32 regulations"
			)
		).toBeVisible();
	});

	it("says when nothing has been checked yet", () => {
		show({ checkLine: undefined });
		expect(
			screen.getByText("Checked daily from 6:00 AM · Not checked yet")
		).toBeVisible();
	});

	it("says a check is running", () => {
		show({ notice: { kind: "running" } });
		expect(screen.getByText("Checking your rules…")).toBeVisible();
	});

	it.each([
		["MODEL_UNAVAILABLE", "Last check failed · AI service unavailable"],
		["ANSWER_REJECTED", "Last check failed · Answer rejected"],
		["TIMED_OUT", "Last check failed · Took too long"],
		["PROCESSING_FAILED", "Last check failed · Our error"],
		["NO_REGULATIONS_TO_COMPARE", "Last check · No regulations to compare"],
		["TOO_MANY_RULES", "Last check · Too many rules to compare"],
		["UNKNOWN", "Last check failed"],
	] as const)("words a run that failed with %s", (failure, words) => {
		show({ notice: { kind: "failed", failure } });
		expect(screen.getByText(words)).toBeVisible();
	});

	it("offers no button to start a check", () => {
		show();
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});
});
