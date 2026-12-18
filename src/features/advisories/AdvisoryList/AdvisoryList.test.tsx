import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouterHarness } from "@/components/utils/MemoryRouterHarness";
import { authTestI18n } from "@/features/auth/testingI18n";
import type { Advisory } from "@/features/advisories/api";
import type { Decide } from "@/features/advisories/AdvisoryDecisionActions";
import { AdvisoryList } from "@/features/advisories/AdvisoryList";
import { DISCREPANCY_ADVISORY as DISCREPANCY } from "@/features/advisories/fixtures";

/** Renders the list and waits for the router to render it: its chips are links. */
const show = async (
	advisories: ReadonlyArray<Advisory>,
	decide?: Decide
): Promise<void> => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<MemoryRouterHarness>
				<AdvisoryList advisories={advisories} decide={decide} />
				<p>Rendered</p>
			</MemoryRouterHarness>
		</I18nextProvider>
	);
	await screen.findByText("Rendered");
};

describe("AdvisoryList", () => {
	it("heads the cards with their count", async () => {
		await show([DISCREPANCY]);
		expect(screen.getByRole("heading").textContent).toBe("Also worth a look 1");
	});

	it("shows five, and the rest on Show all", async () => {
		const user = userEvent.setup();
		await show(
			Array.from({ length: 6 }, (_, index) => ({
				...DISCREPANCY,
				advisoryId: `adv-${index}`,
				headline: `Finding ${index + 1}`,
			}))
		);
		expect(screen.queryByText("Finding 6")).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: /Show all/ }));

		expect(screen.getByText("Finding 6")).toBeVisible();
	});

	it("sends a decision on a card with its subject", async () => {
		const user = userEvent.setup();
		const onDecide = vi.fn();
		await show([DISCREPANCY], { onDecide, pending: false });

		await user.click(
			screen.getByRole("button", {
				name: `Decide on ${DISCREPANCY.headline!}`,
			})
		);
		await user.click(
			await screen.findByRole("menuitem", { name: "Not applicable to us" })
		);

		expect(onDecide).toHaveBeenCalledWith(
			DISCREPANCY.subjectKey,
			"NOT_APPLICABLE"
		);
	});

	it("offers no decision on a card from an API without a subject", async () => {
		await show([{ ...DISCREPANCY, subjectKey: null }], {
			onDecide: vi.fn(),
			pending: false,
		});

		expect(
			screen.queryByRole("button", { name: /^Decide on/ })
		).not.toBeInTheDocument();
	});
});
