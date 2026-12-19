import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { envelope, stubApi } from "@/common/testing/stubApi";
import { siteOfficerFixture } from "@/features/sites/fixtures";
import {
	COMPANY,
	SITES,
	closeSites,
	openSites,
	sitesRoutes,
} from "@/features/sites/testing";

afterEach(closeSites);

const CBP_OFFICERS = `${SITES}/site-cbp/officers`;
const MBT_OFFICERS = `${SITES}/site-mbt/officers`;

/** Opens the page on CBP and waits for its officers. */
const openCbpOfficers = async (): Promise<HTMLElement> => {
	await openSites("?site=site-cbp");
	const table = await screen.findByRole("table", { name: "Officers of CBP" });
	await within(table).findByText("Aisha Rahman");
	return table;
};

const chooseMenuItem = async (name: string, item: string): Promise<void> => {
	await userEvent.click(
		screen.getByRole("button", { name: `Actions for ${name}` })
	);
	await userEvent.click(await screen.findByRole("menuitem", { name: item }));
};

describe("SiteOfficersCard", () => {
	it("lists each officer with their status, date and note", async () => {
		stubApi(sitesRoutes());
		const table = await openCbpOfficers();

		expect(within(table).getByText("Approved")).toBeVisible();
		expect(within(table).getByText("Ben Lim")).toBeVisible();
		expect(within(table).getByText("Not to be deployed")).toBeVisible();
		expect(within(table).getByText("2 Nov 2026")).toBeVisible();
		expect(within(table).getByText("Inducted by the client")).toBeVisible();
	});

	it("adds a person with the status chosen", async () => {
		const calls = stubApi({
			...sitesRoutes(),
			[`GET ${COMPANY}/me/colleagues`]: {
				status: 200,
				body: envelope({
					content: [
						{ membershipId: "m-3", displayName: "Chen Wei", status: "ACTIVE" },
					],
					page: { totalElements: 1 },
				}),
			},
			[`PUT ${MBT_OFFICERS}/m-3`]: {
				status: 200,
				body: envelope(siteOfficerFixture({ membershipId: "m-3" })),
			},
		});
		await openSites();
		expect(await screen.findByText("No officers listed")).toBeVisible();

		await userEvent.click(screen.getByRole("button", { name: "Add officer" }));
		const dialog = await screen.findByRole("dialog", { name: "Add officer" });
		await userEvent.click(within(dialog).getByLabelText("Person"));
		await userEvent.click(
			await screen.findByRole("option", { name: "Chen Wei" })
		);
		await userEvent.click(
			within(dialog).getByRole("radio", { name: "Not to be deployed" })
		);
		await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});
		expect(calls.find((call) => call.method === "PUT")?.body).toMatchObject({
			status: "NOT_TO_BE_DEPLOYED",
			note: null,
		});
	});

	it("changes an entry and keeps its person, without the note in the toast", async () => {
		const calls = stubApi({
			...sitesRoutes(),
			[`PUT ${CBP_OFFICERS}/m-2`]: {
				status: 200,
				body: envelope(siteOfficerFixture({ membershipId: "m-2" })),
			},
		});
		await openCbpOfficers();

		await chooseMenuItem("Ben Lim", "Change");
		const dialog = await screen.findByRole("dialog", {
			name: "Change officer",
		});
		expect(within(dialog).queryByLabelText("Person")).toBeNull();
		await userEvent.click(
			within(dialog).getByRole("radio", { name: "Approved" })
		);
		await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});
		expect(
			calls.find((call) => call.method === "PUT" && call.path.endsWith("/m-2"))
				?.body
		).toEqual({
			status: "APPROVED",
			decidedOn: "2026-12-01",
			note: "Client asked for removal",
		});
		const toast = await screen.findByRole("status");
		expect(toast).toHaveTextContent("Officer saved");
		expect(toast).not.toHaveTextContent("Client asked for removal");
	});

	it("removes an entry only once confirmed", async () => {
		const calls = stubApi({
			...sitesRoutes(),
			[`DELETE ${CBP_OFFICERS}/m-1`]: { status: 204 },
		});
		await openCbpOfficers();

		await chooseMenuItem("Aisha Rahman", "Remove");
		const confirm = await screen.findByRole("dialog", {
			name: "Remove Aisha Rahman from CBP?",
		});
		expect(calls.some((call) => call.method === "DELETE")).toBe(false);
		await userEvent.click(
			within(confirm).getByRole("button", { name: "Remove" })
		);

		await waitFor(() => {
			expect(
				calls
					.filter((call) => call.method === "DELETE")
					.map((call) => call.path)
			).toEqual([`${CBP_OFFICERS}/m-1`]);
		});
	});

	it("is not shown, nor read, without branch:update", async () => {
		const calls = stubApi(sitesRoutes(["branch:read"]));
		await openSites("?site=site-cbp");
		await screen.findByRole("heading", { name: "CBP · Changi Business Park" });

		expect(screen.queryByRole("heading", { name: "Officers" })).toBeNull();
		expect(calls.some((call) => call.path.endsWith("/officers"))).toBe(false);
	});
});
