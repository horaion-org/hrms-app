import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it, vi } from "vitest";
import { authTestI18n } from "@/features/auth/testingI18n";
import {
	AdvisoryCheckPanel,
	type AdvisoryCheckPanelProps,
} from "@/features/advisories/AdvisoryCheckPanel";

const QUIET: AdvisoryCheckPanelProps["checkLine"] = {
	result: "NO_CHANGE",
	checkedOn: "2026-12-17",
	since: "2026-12-16T12:00:00Z",
};

const show = (props: Partial<AdvisoryCheckPanelProps> = {}): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<AdvisoryCheckPanel checkLine={QUIET} notice={undefined} {...props} />
		</I18nextProvider>
	);
};

const checkNow = (
	changes: Partial<NonNullable<AdvisoryCheckPanelProps["checkNow"]>> = {}
): NonNullable<AdvisoryCheckPanelProps["checkNow"]> => ({
	onRun: vi.fn(),
	starting: false,
	refusal: undefined,
	...changes,
});

describe("AdvisoryCheckPanel", () => {
	it("words a quiet check with the day of the run it compared with", () => {
		show();
		expect(
			screen.getByText("Checked Dec 17, 2026 · No changes since Dec 16, 2026")
		).toBeVisible();
	});

	it.each([
		["RUN_STARTED", "Checked Dec 17, 2026 · Changes found, check started"],
		["RUN_ALREADY_OPEN", "Checked Dec 17, 2026 · Check already running"],
		["TOO_MANY_RULES", "Checked Dec 17, 2026 · Too many rules to compare"],
		[
			"NO_REGULATIONS_TO_COMPARE",
			"Checked Dec 17, 2026 · No regulations found yet",
		],
		["RESEARCH_NOT_DONE", "Checked Dec 17, 2026 · Regulations not ready yet"],
		["UNKNOWN", "Checked Dec 17, 2026"],
	] as const)("words a %s check", (result, line) => {
		show({ checkLine: { result, checkedOn: "2026-12-17", since: undefined } });
		expect(screen.getByText(line)).toBeVisible();
	});

	it("says when nothing has been checked yet", () => {
		show({ checkLine: undefined });
		expect(screen.getByText("Not checked yet")).toBeVisible();
	});

	it("starts a check on Check now", async () => {
		const user = userEvent.setup();
		const run = checkNow();
		show({ checkNow: run });

		await user.click(screen.getByRole("button", { name: "Check now" }));

		expect(run.onRun).toHaveBeenCalledOnce();
	});

	it("waits while a check is running, and says so", () => {
		show({ notice: { kind: "running" }, checkNow: checkNow() });
		expect(screen.getByText("Checking your rules…")).toBeVisible();
		expect(screen.getByRole("button", { name: "Check now" })).toBeDisabled();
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

	it("shows why a press was refused", () => {
		show({ checkNow: checkNow({ refusal: "A check is already running." }) });
		expect(screen.getByRole("alert")).toHaveTextContent(
			"A check is already running."
		);
	});

	it("offers no Check now without permission to run one", () => {
		show();
		expect(
			screen.queryByRole("button", { name: "Check now" })
		).not.toBeInTheDocument();
	});
});
