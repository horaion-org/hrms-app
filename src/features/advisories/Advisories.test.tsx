import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetApiClient } from "@/common/api-client";
import { companyWideWorkspace } from "@/common/testing/effectiveWorkspace";
import {
	currentUserReply,
	openApp,
	type OpenedApp,
} from "@/common/testing/openApp";
import {
	accessPassReply,
	envelope,
	problemReply,
	stubApi,
	type StubReply,
} from "@/common/testing/stubApi";
import type { Advisories } from "@/features/advisories/api";
import {
	ADVISORIES_FIXTURE,
	ADVISORIES_FIXTURE_MODEL_WORDS,
	ADVISORIES_FIXTURE_RULE_NAME_WORDS,
	FAILED_RUN,
	NOTHING_YET_FIXTURE,
	PENDING_RUN,
	SUCCEEDED_RUN,
	WORK_POLICY_RULE,
} from "@/features/advisories/fixtures";
import { endSession } from "@/features/auth/session";
import { renderAuthApp } from "@/features/auth/testing";

const ADVISORIES = "/api/v1/companies/c-1/advisories";
const RUNS = `${ADVISORIES}/runs`;
const READ = ["advisory:read"];
const READ_AND_RUN = ["advisory:read", "advisory:run"];

/*
 * The page's own words, with every fold closed (section 1 of the plan,
 * 13_hrms-app-regulation-advisory.md): at most 37 for its fixed parts (title,
 * AI label, check line, Check now, run notice, three group headings) and 8 per
 * advisory shown, its figure labels and rule chips included. The fixture
 * shows three advisories; the model's words and the company's rule names are
 * counted apart, as the fixture states them.
 */
const FIXED_WORDS = 37;
const WORDS_PER_ADVISORY = 8;
const WORD_BUDGET =
	FIXED_WORDS +
	3 * WORDS_PER_ADVISORY +
	ADVISORIES_FIXTURE_MODEL_WORDS +
	ADVISORIES_FIXTURE_RULE_NAME_WORDS;

let app: OpenedApp | undefined;
beforeEach(() => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
	app?.disconnect();
	app?.queryClient.clear();
	app = undefined;
	endSession("expired");
	resetApiClient();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	localStorage.clear();
});

const answered = (advisories: Advisories): StubReply => ({
	status: 200,
	body: envelope(advisories),
});

const routes = (
	permissions: Array<string>,
	extra: Record<string, StubReply | Array<StubReply>> = {}
): Record<string, StubReply | Array<StubReply>> => ({
	"POST /api/v1/public/sessions/refreshes": accessPassReply(),
	"GET /api/v1/me": currentUserReply(),
	"GET /api/v1/me/workspace": {
		status: 200,
		body: envelope(companyWideWorkspace(permissions)),
	},
	[`GET ${ADVISORIES}`]: answered(ADVISORIES_FIXTURE),
	...extra,
});

const open = async (entry = "/advisories"): Promise<OpenedApp> => {
	app = await openApp(entry);
	renderAuthApp(app);
	return app;
};

const title = (): Promise<HTMLElement> =>
	screen.findByRole("heading", { level: 1, name: "Regulation advisories" });

/** Every word in the page's text, the separator dots left out. */
const visibleWords = (root: HTMLElement): number => {
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	let count = 0;
	for (let node = walker.nextNode(); node; node = walker.nextNode())
		count += (node.textContent ?? "")
			.split(/\s+/)
			.filter((word) => word !== "" && word !== "·").length;
	return count;
};

const readsOf = (calls: Array<{ method: string; path: string }>): number =>
	calls.filter((call) => call.method === "GET" && call.path === ADVISORIES)
		.length;

describe("Advisories", () => {
	it("shows the latest check, the note and the advisories by type to a reader", async () => {
		stubApi(routes(READ));
		await open();

		expect(await title()).toBeVisible();
		expect(screen.getByText("AI guidance, not legal advice.")).toBeVisible();
		expect(
			await screen.findByText(
				"Checked Dec 17, 2026 · No changes since Dec 16, 2026"
			)
		).toBeVisible();
		expect(screen.getByText(ADVISORIES_FIXTURE.overallNote!)).toBeVisible();
		expect(
			screen
				.getAllByRole("heading", { level: 2 })
				.map((heading) => heading.textContent)
		).toEqual([
			"Discrepancies 1",
			"Upcoming changes 1",
			"For your awareness 1",
		]);
		expect(
			screen.queryByRole("button", { name: "Check now" })
		).not.toBeInTheDocument();
	});

	it("keeps the page's own words within their budget", async () => {
		stubApi(routes(READ_AND_RUN));
		await open();
		await screen.findByRole("heading", { name: "Discrepancies 1" });

		expect(visibleWords(screen.getByRole("main"))).toBeLessThanOrEqual(
			WORD_BUDGET
		);
	});

	it("sends a person without the key to Forbidden", async () => {
		stubApi(routes([]));
		await open();

		expect(
			await screen.findByRole("heading", {
				level: 1,
				name: "You don’t have access to this page",
			})
		).toBeVisible();
	});

	it("starts a check on Check now, follows it and reads the advisories again once it ends", async () => {
		const user = userEvent.setup();
		const calls = stubApi(
			routes(READ_AND_RUN, {
				[`GET ${ADVISORIES}`]: [
					answered(ADVISORIES_FIXTURE),
					answered({ ...ADVISORIES_FIXTURE, latestRun: PENDING_RUN }),
					answered({
						...ADVISORIES_FIXTURE,
						latestRun: { ...SUCCEEDED_RUN, runId: PENDING_RUN.runId },
					}),
				],
				[`POST ${RUNS}`]: { status: 202, body: envelope(PENDING_RUN) },
				[`GET ${RUNS}/${PENDING_RUN.runId}`]: {
					status: 200,
					body: envelope({ ...SUCCEEDED_RUN, runId: PENDING_RUN.runId }),
				},
			})
		);
		await open();

		await user.click(await screen.findByRole("button", { name: "Check now" }));

		await waitFor(() => {
			expect(readsOf(calls)).toBe(3);
		});
		expect(
			calls.filter((call) => call.method === "POST" && call.path === RUNS)
		).toHaveLength(1);
		expect(
			calls.some((call) => call.path === `${RUNS}/${PENDING_RUN.runId}`)
		).toBe(true);
		expect(screen.queryByText("Checking your rules…")).not.toBeInTheDocument();
	});

	it("follows a check the daily job started, and waits for it", async () => {
		const calls = stubApi(
			routes(READ_AND_RUN, {
				[`GET ${ADVISORIES}`]: answered({
					...ADVISORIES_FIXTURE,
					latestRun: { ...PENDING_RUN, status: "RUNNING" },
				}),
				[`GET ${RUNS}/${PENDING_RUN.runId}`]: {
					status: 200,
					body: envelope({ ...PENDING_RUN, status: "RUNNING" }),
				},
			})
		);
		await open();

		expect(await screen.findByText("Checking your rules…")).toBeVisible();
		expect(screen.getByRole("button", { name: "Check now" })).toBeDisabled();
		await waitFor(() => {
			expect(
				calls.some((call) => call.path === `${RUNS}/${PENDING_RUN.runId}`)
			).toBe(true);
		});
	});

	it("explains a failed check and keeps the earlier advisories", async () => {
		stubApi(
			routes(READ, {
				[`GET ${ADVISORIES}`]: answered({
					...ADVISORIES_FIXTURE,
					latestRun: FAILED_RUN,
				}),
			})
		);
		await open();

		expect(
			await screen.findByText("Last check failed · AI service unavailable")
		).toBeVisible();
		expect(
			screen.getByRole("heading", { name: "Discrepancies 1" })
		).toBeVisible();
	});

	it.each([
		[
			problemReply(409, "COMPANY_INDUSTRY_NOT_SET"),
			"Set your industry in Company profile first.",
		],
		[
			problemReply(409, "NO_REGULATIONS_TO_COMPARE"),
			"No regulations found for your profile yet. Try tomorrow.",
		],
		[
			problemReply(429, "RATE_LIMITED", { "Retry-After": "600" }),
			"Checked recently. Try again in 10 minutes.",
		],
		[
			problemReply(503, "ADVISORIES_NOT_CONFIGURED"),
			"Checks are switched off here.",
		],
	])("words a refused check: %o", async (reply, words) => {
		const user = userEvent.setup();
		stubApi(routes(READ_AND_RUN, { [`POST ${RUNS}`]: reply }));
		await open();

		await user.click(await screen.findByRole("button", { name: "Check now" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(words);
	});

	it("says research is in progress when a check is refused for want of regulations", async () => {
		const user = userEvent.setup();
		stubApi(
			routes(READ_AND_RUN, {
				[`GET ${ADVISORIES}`]: answered({
					...ADVISORIES_FIXTURE,
					researchInProgress: true,
				}),
				[`POST ${RUNS}`]: problemReply(409, "NO_REGULATIONS_TO_COMPARE"),
			})
		);
		await open();

		await user.click(await screen.findByRole("button", { name: "Check now" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Researching regulations for your profile. This takes a few minutes."
		);
	});

	it("opens a related rule from its chip on the rule's own screen", async () => {
		const user = userEvent.setup();
		stubApi(routes(READ));
		const opened = await open();

		await user.click(
			await screen.findByRole("link", {
				name: "Work policy · Most hours a day",
			})
		);

		await waitFor(() => {
			expect(opened.router.state.location.pathname).toBe("/settings");
		});
		expect(opened.router.state.location.search).toEqual({
			section: "scheduling",
			rule: WORK_POLICY_RULE.ruleId,
		});
	});

	it("follows the check already running instead of reporting a refusal", async () => {
		const user = userEvent.setup();
		const calls = stubApi(
			routes(READ_AND_RUN, {
				[`POST ${RUNS}`]: problemReply(409, "ADVISORY_RUN_OPEN"),
			})
		);
		await open();

		await user.click(await screen.findByRole("button", { name: "Check now" }));

		await waitFor(() => {
			expect(readsOf(calls)).toBe(2);
		});
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});

	it("asks for the industry first, linking to the company profile", async () => {
		const user = userEvent.setup();
		stubApi(
			routes(READ, {
				[`GET ${ADVISORIES}`]: answered({
					...NOTHING_YET_FIXTURE,
					industrySet: false,
				}),
			})
		);
		const opened = await open();

		await user.click(
			await screen.findByRole("link", { name: "Company profile" })
		);

		await waitFor(() => {
			expect(opened.router.state.location.pathname).toBe("/settings");
		});
		expect(opened.router.state.location.search).toEqual({
			section: "profile",
		});
	});

	it.each([
		[
			"no regulations yet",
			{
				...NOTHING_YET_FIXTURE,
				latestCheck: {
					checkedOn: "2026-12-17",
					result: "RESEARCH_NOT_DONE",
				},
			},
			"No regulations found for your profile yet.",
		],
		[
			"research in progress and no regulations yet",
			{
				...NOTHING_YET_FIXTURE,
				researchInProgress: true,
				latestCheck: {
					checkedOn: "2026-12-17",
					result: "RESEARCH_NOT_DONE",
				},
			},
			"Researching regulations for your profile. This takes a few minutes.",
		],
		[
			"no advisories from the last check",
			{ ...NOTHING_YET_FIXTURE, run: SUCCEEDED_RUN },
			"No advisories from the last check.",
		],
		["no check yet", NOTHING_YET_FIXTURE, "No check yet."],
	] as const)("says when there is %s", async (_, advisories, words) => {
		stubApi(routes(READ, { [`GET ${ADVISORIES}`]: answered(advisories) }));
		await open();

		expect(await screen.findByText(words)).toBeVisible();
	});

	it("opens an advisory's source in a new tab, and shows no link that is not https", async () => {
		const user = userEvent.setup();
		const [discrepancy, ...others] = ADVISORIES_FIXTURE.advisories;
		stubApi(
			routes(READ, {
				[`GET ${ADVISORIES}`]: {
					status: 200,
					body: envelope({
						...ADVISORIES_FIXTURE,
						advisories: [
							discrepancy,
							{
								...others[0],
								regulation: {
									...others[0]?.regulation,
									sourceUrl: "javascript:alert(1)",
								},
							},
						],
					}),
				},
			})
		);
		await open();
		const [first, second] = await screen.findAllByRole("button", {
			name: "Details",
		});

		await user.click(first!);
		await user.click(second!);

		const links = within(screen.getByRole("main")).getAllByRole("link", {
			name: /^Open the source/,
		});
		expect(links).toHaveLength(1);
		expect(links[0]).toHaveAttribute("target", "_blank");
		expect(links[0]).toHaveAttribute("rel", "noopener noreferrer");
	});
});
