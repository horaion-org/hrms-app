import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import {
	envelope,
	problemReply,
	stubApi,
	type StubReply,
} from "@/common/testing/stubApi";
import { siteFixture } from "@/features/sites/fixtures";
import {
	SITES,
	closeSites,
	openSites,
	sitesRoutes,
} from "@/features/sites/testing";

afterEach(closeSites);

const openCreate = async (): Promise<HTMLElement> => {
	await openSites();
	await userEvent.click(
		await screen.findByRole("button", { name: "Create site" })
	);
	return screen.findByRole("dialog", { name: "Create site" });
};

const typeInto = async (
	dialog: HTMLElement,
	name: string,
	text: string
): Promise<void> => {
	await userEvent.type(within(dialog).getByRole("textbox", { name }), text);
};

const fillSite = async (dialog: HTMLElement): Promise<void> => {
	await typeInto(dialog, "Code", "RFL");
	await typeInto(dialog, "Name", "Raffles Place");
	await typeInto(dialog, "Client", "Raffles Holdings");
	await typeInto(dialog, "Address", "1 Raffles Place");
};

const withCreate = (reply: StubReply): Record<string, StubReply> => ({
	...sitesRoutes(),
	[`POST ${SITES}`]: reply,
});

describe("SiteDialog", () => {
	it("creates a site in the only branch, sending empty details as none", async () => {
		const calls = stubApi(
			withCreate({ status: 201, body: envelope(siteFixture()) })
		);
		const dialog = await openCreate();
		await fillSite(dialog);
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Create site" })
		);

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});
		expect(
			calls.find((call) => call.method === "POST" && call.path === SITES)?.body
		).toEqual({
			code: "RFL",
			name: "Raffles Place",
			clientName: "Raffles Holdings",
			address: "1 Raffles Place",
			siteType: null,
			contractStart: null,
			contractEnd: null,
			contractedHoursPerMonth: null,
			clientContactName: null,
			siteSupervisorMembershipId: null,
			requirements: null,
			approvedOfficersOnly: false,
		});
	});

	it("puts a taken code on the code field", async () => {
		stubApi(withCreate(problemReply(409, "SITE_CODE_CONFLICT")));
		const dialog = await openCreate();
		await fillSite(dialog);
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Create site" })
		);

		expect(
			await within(dialog).findByText("A site with code RFL already exists.")
		).toBeVisible();
		expect(within(dialog).getByRole("textbox", { name: "Code" })).toHaveFocus();
	});

	it("keeps the code on edit and sends the status", async () => {
		const calls = stubApi({
			...sitesRoutes(),
			[`PUT ${SITES}/site-mbt`]: { status: 200, body: envelope(siteFixture()) },
		});
		await openSites();
		await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
		const dialog = await screen.findByRole("dialog", { name: "Edit site" });

		expect(
			within(dialog).getByRole("textbox", { name: "Code" })
		).toBeDisabled();
		await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});
		expect(calls.find((call) => call.method === "PUT")?.body).toMatchObject({
			code: "MBT",
			status: "ACTIVE",
			siteSupervisorMembershipId: "m-1",
		});
	});

	it("sends approved officers only when ticked on edit", async () => {
		const calls = stubApi({
			...sitesRoutes(),
			[`PUT ${SITES}/site-mbt`]: { status: 200, body: envelope(siteFixture()) },
		});
		await openSites();
		await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
		const dialog = await screen.findByRole("dialog", { name: "Edit site" });
		const approvedOnly = within(dialog).getByRole("checkbox", {
			name: "Approved officers only",
		});

		expect(approvedOnly).not.toBeChecked();
		await userEvent.click(approvedOnly);
		await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(calls.find((call) => call.method === "PUT")?.body).toMatchObject({
				approvedOfficersOnly: true,
			});
		});
	});
});
