import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { envelope, problemReply, stubApi } from "@/common/testing/stubApi";
import {
	departmentShiftFixture,
	shiftFixture,
} from "@/features/scheduling/shifts/fixtures";
import { postFixture } from "@/features/sites/fixtures";
import {
	COMPANY,
	DEPARTMENT_SHIFTS,
	EVERY_KEY,
	SITES,
	closeSites,
	openSites,
	sitesRoutes,
} from "@/features/sites/testing";

afterEach(closeSites);

const POSTS = `${SITES}/site-mbt/posts`;
const NEW_POST = postFixture({
	postId: "post-mbt-p03",
	code: "MBT-P03",
	name: "Gate",
});
const SHIFT_SAVED = {
	status: 201,
	body: envelope(departmentShiftFixture()),
};

const openAddPost = async (): Promise<HTMLElement> => {
	await openSites();
	await userEvent.click(
		await screen.findByRole("button", { name: "Add post" })
	);
	return screen.findByRole("dialog", { name: "Add post" });
};

/** Opens a select or combobox named `name` in `dialog` and picks `option`. */
const pick = async (
	dialog: HTMLElement,
	name: RegExp,
	option: string
): Promise<void> => {
	await userEvent.click(within(dialog).getByRole("button", { name }));
	await userEvent.click(await screen.findByRole("option", { name: option }));
};

const fillPost = async (dialog: HTMLElement): Promise<void> => {
	await userEvent.type(
		within(dialog).getByRole("textbox", { name: "Post code" }),
		"MBT-P03"
	);
	await userEvent.type(
		within(dialog).getByRole("textbox", { name: "Name" }),
		"Gate"
	);
	await pick(dialog, /^Type/, "Static");
	await pick(dialog, /^Department/, "Patrol");
};

type Calls = ReturnType<typeof stubApi>;

const shiftPosts = (calls: Calls): Calls =>
	calls.filter(
		(call) => call.method === "POST" && call.path === DEPARTMENT_SHIFTS
	);

describe("PostDialog", () => {
	it("saves the post, then each preset shift in order, named after the post and grouped by the site", async () => {
		const calls = stubApi({
			...sitesRoutes(),
			[`POST ${POSTS}`]: { status: 201, body: envelope(NEW_POST) },
			[`POST ${DEPARTMENT_SHIFTS}`]: SHIFT_SAVED,
		});
		const dialog = await openAddPost();
		await fillPost(dialog);
		await waitFor(() => {
			expect(calls.some((call) => call.path.endsWith("/job-titles"))).toBe(
				true
			);
		});
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Add post" })
		);

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});
		expect(
			calls.find((call) => call.method === "POST" && call.path === POSTS)?.body
		).toEqual({
			code: "MBT-P03",
			name: "Gate",
			postType: "Static",
			departmentId: "d-1",
			officersPerShift: 1,
			minimumGradeId: null,
			requiredSkillIds: [],
		});
		expect(shiftPosts(calls).map((call) => call.body)).toEqual([
			expect.objectContaining({
				name: "MBT-P03 Day",
				group: "MBT",
				startTime: "07:00",
				endTime: "19:00",
				postId: "post-mbt-p03",
				jobTitleIds: ["jt-officer", "jt-senior"],
			}),
			expect.objectContaining({
				name: "MBT-P03 Night",
				group: "MBT",
				postId: "post-mbt-p03",
			}),
		]);
	});

	it("keeps the post when a shift is refused, and tries only the rest again", async () => {
		const calls = stubApi({
			...sitesRoutes(),
			[`POST ${POSTS}`]: { status: 201, body: envelope(NEW_POST) },
			[`POST ${DEPARTMENT_SHIFTS}`]: [
				SHIFT_SAVED,
				problemReply(409, "DEPARTMENT_INACTIVE"),
				SHIFT_SAVED,
			],
		});
		const dialog = await openAddPost();
		await fillPost(dialog);
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Add post" })
		);

		expect(
			await within(dialog).findByText(
				"Post saved. MBT-P03 Night not saved: This department is inactive. Activate it first."
			)
		).toBeVisible();
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Try the rest again" })
		);

		await waitFor(() => {
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		});
		expect(
			calls.filter((call) => call.method === "POST" && call.path === POSTS)
		).toHaveLength(1);
		expect(
			shiftPosts(calls).map((call) => (call.body as { name: string }).name)
		).toEqual(["MBT-P03 Day", "MBT-P03 Night", "MBT-P03 Night"]);
	});

	it("offers no shifts without shift:create, and says a scheduler adds them", async () => {
		stubApi(
			sitesRoutes(
				EVERY_KEY.filter((permission) => permission !== "shift:create")
			)
		);
		const dialog = await openAddPost();

		expect(
			within(dialog).getByText("Shifts are added by a scheduler.")
		).toBeVisible();
		expect(
			within(dialog).queryByRole("radio", { name: /12-hour day and night/ })
		).toBeNull();
	});

	it("offers to update the post's shifts' job titles when its minimum grade changes", async () => {
		const lobbyShift = {
			...departmentShiftFixture(
				shiftFixture({ shiftId: "mbt-day", name: "MBT-P01 Day", group: "MBT" })
			),
			postId: "post-mbt-p01",
		};
		stubApi({
			...sitesRoutes(),
			[`GET ${COMPANY}/shifts`]: { status: 200, body: envelope([lobbyShift]) },
		});
		await openSites();
		await userEvent.click(
			await screen.findByRole("button", { name: "Edit Lobby" })
		);
		const dialog = await screen.findByRole("dialog", { name: "Edit post" });

		expect(
			within(dialog).queryByRole("checkbox", { name: /job titles/ })
		).toBeNull();
		await pick(dialog, /^Minimum grade/, "SSO · Senior Security Officer");

		expect(
			within(dialog).getByRole("checkbox", {
				name: "Update the post’s shift’s job titles",
			})
		).toBeChecked();
	});
});
