import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { envelope, stubApi } from "@/common/testing/stubApi";
import { siteFixture } from "@/features/sites/fixtures";
import {
	SITES,
	closeSites,
	openSites,
	sitesRoutes,
} from "@/features/sites/testing";

afterEach(closeSites);

const details = async (): Promise<HTMLElement> =>
	(
		await screen.findByRole("heading", { name: "MBT · Marina Bay Tower" })
	).closest("section") as HTMLElement;

describe("SiteDetails", () => {
	it("shows the site's contract details, and Edit opens the site", async () => {
		stubApi(sitesRoutes());
		await openSites();
		const card = await details();

		expect(within(card).getByText("Marina Bay Holdings")).toBeVisible();
		expect(within(card).getByText("1 Marina Boulevard")).toBeVisible();
		expect(within(card).getByText("1 Jan 2026 – 31 Dec 2027")).toBeVisible();
		expect(within(card).getByText("2190 h a month")).toBeVisible();
		expect(within(card).getByText("Assigned")).toBeVisible();
		await userEvent.click(within(card).getByRole("button", { name: "Edit" }));
		expect(
			await screen.findByRole("dialog", { name: "Edit site" })
		).toBeVisible();
	});

	it("reads a detail not set as a dash", async () => {
		stubApi({
			...sitesRoutes(),
			[`GET ${SITES}/site-mbt`]: {
				status: 200,
				body: envelope(
					siteFixture({ clientContactName: null, requirements: null })
				),
			},
		});
		await openSites();
		const card = await details();

		expect(within(card).getAllByText("—")).toHaveLength(2);
	});

	it("says only approved officers work at the site when set, and nothing otherwise", async () => {
		stubApi({
			...sitesRoutes(),
			[`GET ${SITES}/site-mbt`]: {
				status: 200,
				body: envelope(siteFixture({ approvedOfficersOnly: true })),
			},
		});
		await openSites();
		const card = await details();

		expect(within(card).getByText("Approved officers only")).toBeVisible();
	});

	it("leaves the officers row out when any officer may work there", async () => {
		stubApi(sitesRoutes());
		await openSites();
		const card = await details();

		expect(
			within(card).queryByText("Approved officers only")
		).not.toBeInTheDocument();
	});

	it("reads the hours rostered this month alone when the contract states none", async () => {
		stubApi({
			...sitesRoutes(),
			[`GET ${SITES}/site-mbt`]: {
				status: 200,
				body: envelope(siteFixture({ contractedHoursPerMonth: null })),
			},
		});
		await openSites();
		const card = await details();

		expect(await within(card).findByText("1250 h")).toBeVisible();
	});
});
