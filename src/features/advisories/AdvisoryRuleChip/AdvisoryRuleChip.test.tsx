import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { MemoryRouterHarness } from "@/components/utils/MemoryRouterHarness";
import { authTestI18n } from "@/features/auth/testingI18n";
import type { AdvisoryRelatedRule } from "@/features/advisories/api";
import { AdvisoryRuleChip } from "@/features/advisories/AdvisoryRuleChip";
import { WORK_POLICY_RULE } from "@/features/advisories/fixtures";

const show = (changes: Partial<AdvisoryRelatedRule> = {}): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<MemoryRouterHarness>
				<AdvisoryRuleChip rule={{ ...WORK_POLICY_RULE, ...changes }} />
			</MemoryRouterHarness>
		</I18nextProvider>
	);
};

describe("AdvisoryRuleChip", () => {
	it("links a work policy rule to Settings, where it opens for editing, and marks that it differs", async () => {
		show();

		expect(
			await screen.findByRole("link", {
				name: "Work policy · Most hours a day",
			})
		).toHaveAttribute(
			"href",
			`/settings?section=scheduling&rule=${WORK_POLICY_RULE.ruleId}`
		);
		expect(screen.getByText("Differs")).toBeVisible();
	});

	it("names a department constraint's department and links to its Constraints in its Branch", async () => {
		show({
			level: "DEPARTMENT",
			departmentId: "d-1",
			departmentName: "Kitchen",
			branchId: "b-1",
			relation: "MATCHES",
		});

		expect(
			await screen.findByRole("link", {
				name: "Constraints · Kitchen · Most hours a day",
			})
		).toHaveAttribute(
			"href",
			`/scheduling?view=constraints&branch=b-1&department=d-1&rule=${WORK_POLICY_RULE.ruleId}`
		);
		expect(screen.getByText("Matches")).toBeVisible();
	});

	it("links a shift to its Shifts without a Branch when none is sent", async () => {
		show({
			kind: "SHIFT",
			name: "Morning",
			level: null,
			departmentId: "d-1",
			departmentName: "Kitchen",
		});

		expect(
			await screen.findByRole("link", { name: "Shifts · Kitchen · Morning" })
		).toHaveAttribute(
			"href",
			`/scheduling?view=shifts&department=d-1&shift=${WORK_POLICY_RULE.ruleId}`
		);
	});

	it("says a rule no longer exists, with no link", async () => {
		show({ name: null, relation: "RELATED" });

		expect(await screen.findByText("Rule no longer exists")).toBeVisible();
		expect(screen.getByText("Related")).toBeVisible();
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
	});

	it("shows no mark for a relation a newer API adds", async () => {
		show({ relation: "UNKNOWN" });

		await screen.findByRole("link");
		expect(screen.queryByText("Differs")).not.toBeInTheDocument();
	});

	it("shows markup in a rule's name as the characters it is", async () => {
		show({ name: "<b>Most hours</b>" });

		expect(
			await screen.findByRole("link", {
				name: "Work policy · <b>Most hours</b>",
			})
		).toBeVisible();
	});
});
