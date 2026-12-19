import { render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, it, vi } from "vitest";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { ApiProblemError } from "@/common/problem";
import { envelope, stubApi } from "@/common/testing/stubApi";
import { authTestI18n } from "@/features/auth/testingI18n";
import type { SiteOfficer, SiteOfficerBody } from "@/features/sites/api";
import { siteOfficerFixture } from "@/features/sites/fixtures";
import { SiteOfficerDialog } from "@/features/sites/SiteOfficerDialog";

type Submit = (membershipId: string, body: SiteOfficerBody) => Promise<void>;

afterEach(() => {
	resetApiClient();
	vi.unstubAllGlobals();
});

const show = (onSubmit: Submit, editing?: SiteOfficer): void => {
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
	stubApi({
		"GET /api/v1/companies/c-1/me/colleagues": {
			status: 200,
			body: envelope({ content: [], page: { totalElements: 0 } }),
		},
	});
	render(
		<QueryClientProvider client={new QueryClient()}>
			<I18nextProvider i18n={authTestI18n}>
				<SiteOfficerDialog
					companyId="c-1"
					editing={editing}
					siteCode="CBP"
					onClose={vi.fn()}
					onSubmit={onSubmit}
				/>
			</I18nextProvider>
		</QueryClientProvider>
	);
};

describe("SiteOfficerDialog", () => {
	it("asks for a person before sending", async () => {
		const onSubmit = vi.fn<Submit>(() => Promise.resolve());
		show(onSubmit);
		const dialog = screen.getByRole("dialog", { name: "Add officer" });

		await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

		expect(await within(dialog).findByText("Choose a person.")).toBeVisible();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it("keeps the person on change and sends an emptied note as none", async () => {
		const onSubmit = vi.fn<Submit>(() => Promise.resolve());
		show(onSubmit, siteOfficerFixture());
		const dialog = screen.getByRole("dialog", { name: "Change officer" });

		expect(
			within(dialog).getByRole("radio", { name: "Approved" })
		).toBeChecked();
		await userEvent.clear(
			within(dialog).getByRole("textbox", { name: "Note" })
		);
		await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(onSubmit).toHaveBeenCalledWith("m-1", {
				status: "APPROVED",
				decidedOn: "2026-11-02",
				note: null,
			});
		});
	});

	it("puts a refused note on the note field", async () => {
		show(
			() =>
				Promise.reject(
					new ApiProblemError({
						message: "API says no",
						status: 400,
						fieldErrors: [{ field: "note", message: "too long" }],
						reason: "http",
					})
				),
			siteOfficerFixture()
		);
		const dialog = screen.getByRole("dialog", { name: "Change officer" });

		await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

		expect(
			await within(dialog).findByText("The note wasn’t accepted.")
		).toBeVisible();
	});
});
