import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { envelope, stubApi } from "@/common/testing/stubApi";
import {
	departmentShiftFixture,
	shiftFixture,
} from "@/features/scheduling/shifts/fixtures";
import {
	COMPANY,
	closeSites,
	openSites,
	sitesRoutes,
} from "@/features/sites/testing";

afterEach(closeSites);

const EVERY_DAY = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

/** A live shift of MBT's lobby post. */
const lobbyShift = (
	shiftId: string,
	name: string,
	startTime: string,
	endTime: string
): unknown => ({
	...departmentShiftFixture(
		shiftFixture({
			shiftId,
			name,
			group: "MBT",
			startTime,
			endTime,
			days: [...EVERY_DAY],
		})
	),
	postId: "post-mbt-p01",
});

const tile = (title: string): HTMLElement =>
	screen.getByText(title).closest("section") as HTMLElement;

describe("Sites and posts", () => {
	it("lists the sites and shows the first one's details and posts", async () => {
		stubApi({
			...sitesRoutes(),
			[`GET ${COMPANY}/shifts`]: {
				status: 200,
				body: envelope([
					lobbyShift("mbt-day", "MBT-P01 Day", "07:00", "19:00"),
					lobbyShift("mbt-night", "MBT-P01 Night", "19:00", "07:00"),
				]),
			},
		});
		const sites = await openSites();

		expect(
			screen.getByRole("heading", { level: 1, name: "Sites and posts" })
		).toBeVisible();
		await within(sites).findByText("Marina Bay Tower");
		expect(within(sites).getByText("Changi Business Park")).toBeVisible();
		expect(
			await screen.findByRole("heading", { name: "MBT · Marina Bay Tower" })
		).toBeVisible();
		const posts = await screen.findByRole("table", { name: "Posts of MBT" });
		await within(posts).findByText("Lobby");
		// Coverage is also on the phone's summary line, so it reads twice.
		expect(within(posts).getAllByText("24/7 · 12h D/N")[0]).toBeVisible();
		expect(tile("Active sites")).toHaveTextContent("2");
		expect(tile("Officers a day")).toHaveTextContent("4");
		expect(await screen.findByText("1250 of 2190 h")).toBeVisible();
	});

	it("shows each post's staffing over the next 7 days and the open shifts in all", async () => {
		const calls = stubApi(sitesRoutes());
		await openSites();
		const posts = await screen.findByRole("table", { name: "Posts of MBT" });

		expect(await within(posts).findByText("Staffed")).toBeVisible();
		expect(within(posts).getByText("2 open")).toBeVisible();
		expect(tile("Open shifts (7 days)")).toHaveTextContent("16");
		expect(
			calls
				.filter((call) => call.path === `${COMPANY}/site-coverage`)
				.some((call) => call.search.includes("siteId=site-mbt"))
		).toBe(true);
	});

	it("reads a post open only on days without a roster as not rostered", async () => {
		stubApi(sitesRoutes());
		await openSites("?site=site-cbp");
		const posts = await screen.findByRole("table", { name: "Posts of CBP" });

		expect(await within(posts).findByText("Not rostered")).toBeVisible();
		expect(within(posts).getByText("Staffed")).toBeVisible();
		expect(await screen.findByText("0 of 2190 h")).toBeVisible();
	});

	it("shows the chosen site's details and posts", async () => {
		stubApi(sitesRoutes());
		const sites = await openSites();

		await userEvent.click(
			await within(sites).findByRole("button", { name: /Changi Business Park/ })
		);

		expect(
			await screen.findByRole("heading", {
				name: "CBP · Changi Business Park",
			})
		).toBeVisible();
		const posts = await screen.findByRole("table", { name: "Posts of CBP" });
		expect(await within(posts).findByText("Main gate")).toBeVisible();
	});

	it("hides Create site, Edit and Add post without branch:update", async () => {
		stubApi(sitesRoutes(["branch:read"]));
		await openSites();
		await screen.findByRole("heading", { name: "MBT · Marina Bay Tower" });

		expect(screen.queryByRole("button", { name: "Create site" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Add post" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
	});
});
