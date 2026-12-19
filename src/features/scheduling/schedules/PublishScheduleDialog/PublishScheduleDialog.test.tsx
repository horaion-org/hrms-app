import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { problemReply, stubApi } from "@/common/testing/stubApi";
import { authTestI18n } from "@/features/auth/testingI18n";
import type { Schedule } from "@/features/scheduling/schedules/api";
import { generatedScheduleFixture } from "@/features/scheduling/schedules/fixtures";
import { PublishScheduleDialog } from "@/features/scheduling/schedules/PublishScheduleDialog";

/** Opens the publish dialog, in one step, for one schedule. */
const renderDialog = (schedule: Schedule): void => {
	const client = new QueryClient();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<QueryClientProvider client={client}>
				<PublishScheduleDialog
					companyId="c-1"
					schedule={schedule}
					onClose={() => {}}
				/>
			</QueryClientProvider>
		</I18nextProvider>
	);
};

it("says a part of a week becomes final for its own days", () => {
	renderDialog(
		generatedScheduleFixture({
			status: "GENERATED",
			coveredFrom: "2026-10-14",
			coveredTo: "2026-10-16",
		})
	);

	expect(
		screen.getByRole("dialog", { name: "Publish these days?" })
	).toHaveTextContent(
		/Publishing makes this roster final for its days \(Oct 14\s?–\s?16, 2026\)\. It can’t be regenerated/
	);
});

it("says a whole-week schedule becomes final for its week", () => {
	renderDialog(generatedScheduleFixture({ status: "GENERATED" }));

	expect(
		screen.getByRole("dialog", { name: "Publish these days?" })
	).toHaveTextContent(
		"Publishing makes this roster final for its week. It can’t be regenerated"
	);
});

it("says why a roster with shifts for people not cleared that day is not published", async () => {
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
	stubApi({
		"POST /api/v1/companies/c-1/branches/b-1/departments/d-1/schedules/s-1/approval":
			problemReply(409, "SCHEDULE_SHIFTS_NOT_CLEARED"),
	});
	renderDialog(generatedScheduleFixture({ status: "GENERATED" }));
	const dialog = screen.getByRole("dialog", { name: "Publish these days?" });

	await userEvent.click(
		within(dialog).getByRole("button", { name: /^Publish/ })
	);

	expect(
		await within(dialog).findByText(
			"Some shifts go to people not cleared that day. Change them, then publish."
		)
	).toBeVisible();
});

it("says why a roster with shifts for people not qualified for their post is not published", async () => {
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
	stubApi({
		"POST /api/v1/companies/c-1/branches/b-1/departments/d-1/schedules/s-1/approval":
			problemReply(409, "SCHEDULE_SHIFTS_NOT_QUALIFIED"),
	});
	renderDialog(generatedScheduleFixture({ status: "GENERATED" }));
	const dialog = screen.getByRole("dialog", { name: "Publish these days?" });

	await userEvent.click(
		within(dialog).getByRole("button", { name: /^Publish/ })
	);

	expect(
		await within(dialog).findByText(
			"Some shifts go to people not qualified for their post that day. Change them, then publish."
		)
	).toBeVisible();
});

afterEach(() => {
	resetApiClient();
	vi.unstubAllGlobals();
});
