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
	BREAK_COMPARISON,
	DISCREPANCY_ADVISORY,
	FAILED_RUN,
	LATER_DECISION,
	NOTHING_YET_FIXTURE,
	OLDER_FINDING_ADVISORY,
	PENDING_RUN,
	REST_BETWEEN_SHIFTS_RULE,
	SUCCEEDED_RUN,
	WITH_CARDS_FIXTURE,
} from "@/features/advisories/fixtures";
import { endSession } from "@/features/auth/session";
import { renderAuthApp } from "@/features/auth/testing";

const ADVISORIES = "/api/v1/companies/c-1/advisories";
const RUNS = `${ADVISORIES}/runs`;
const DECISIONS = `${ADVISORIES}/decisions`;
const READ = ["advisory:read"];
const READ_AND_DECIDE = ["advisory:read", "advisory:run"];

/*
 * The word budget (Moses, 2026-12-18, replacing the plan's "fewer than the
 * page before", which a page showing five comparisons cannot meet): with
 * every fold closed, the page's own words for a person with `advisory:run`
 * are at most `OWN_WORD_BUDGET` on `ADVISORIES_FIXTURE` (five comparisons,
 * three changes to come, the folded lines closed, no cards). Own words are
 * everything on screen less the model's words and the company's own names,
 * which the fixture counts; text only screen readers get (`sr-only`) is not
 * on screen.
 *
 * Raised from 90 on 2026-12-30 to show the evidence, by what each part shows:
 * the law's figure on the two matches, 8; each comparison's citation, 17;
 * how many shifts have no break and the fold that lists them, 4;
 * Details on the three changes to come, 3; how much was compared, 6;
 * the Announced tag on each change to come, 3.
 */
const OWN_WORD_BUDGET = 131;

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

/** Every word on screen, the separator dots and screen-reader-only text left out. */
const visibleWords = (root: HTMLElement): number => {
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	let count = 0;
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		if (node.parentElement?.closest(".sr-only")) continue;
		count += (node.textContent ?? "")
			.split(/\s+/)
			.filter((word) => word !== "" && word !== "·").length;
	}
	return count;
};

const readsOf = (calls: Array<{ method: string; path: string }>): number =>
	calls.filter((call) => call.method === "GET" && call.path === ADVISORIES)
		.length;

/** Opens the decision menu named for an item and picks a decision. */
const decide = async (
	user: ReturnType<typeof userEvent.setup>,
	item: string,
	decision: string
): Promise<void> => {
	await user.click(
		await screen.findByRole("button", { name: `Decide on ${item}` })
	);
	await user.click(await screen.findByRole("menuitem", { name: decision }));
};

describe("Advisories", () => {
	it("shows a reader when checks run, the latest one, the three numbers and the sections in order", async () => {
		stubApi(routes(READ));
		await open();

		expect(await title()).toBeVisible();
		expect(screen.getByText("AI guidance, not legal advice.")).toBeVisible();
		// The start is shown on the viewer's own clock, so the test does not fix the hour.
		expect(
			await screen.findByText(
				/^Checked daily from \d{1,2}:\d{2}\s?[AP]M · Dec 17, no changes · 14 rules checked against 32 regulations$/
			)
		).toBeVisible();
		expect(screen.getByRole("region", { name: "To fix" })).toHaveTextContent(
			"2"
		);
		expect(
			screen
				.getAllByRole("heading", { level: 2 })
				.map((heading) => heading.textContent)
		).toEqual(["Your rules", "Coming up"]);
		expect(
			screen.getByRole("button", { name: "2 handled outside Horaion" })
		).toBeVisible();
		expect(
			screen.queryByRole("button", { name: /^Decide on/ })
		).not.toBeInTheDocument();
	});

	it("keeps its own words within the budget", async () => {
		stubApi(routes(READ_AND_DECIDE));
		await open();
		await screen.findByRole("heading", { name: "Your rules" });

		const ownWords =
			visibleWords(screen.getByRole("main")) -
			ADVISORIES_FIXTURE_MODEL_WORDS -
			ADVISORIES_FIXTURE_RULE_NAME_WORDS;

		expect(ownWords).toBeLessThanOrEqual(OWN_WORD_BUDGET);
	});

	it("offers no way to start a check: checks run by themselves", async () => {
		stubApi(routes(READ_AND_DECIDE));
		await open();
		await screen.findByRole("heading", { name: "Your rules" });

		expect(
			screen.queryByRole("button", { name: "Check now" })
		).not.toBeInTheDocument();
	});

	it("says only that checks run daily when the API sends no start and no counts", async () => {
		stubApi(
			routes(READ, {
				[`GET ${ADVISORIES}`]: answered({
					...ADVISORIES_FIXTURE,
					run: { ...SUCCEEDED_RUN, rulesCompared: null },
					dailyCheckFrom: null,
				}),
			})
		);
		await open();

		expect(
			await screen.findByText("Checked daily · Dec 17, no changes")
		).toBeVisible();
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

	it("follows a check the daily job started and reads the advisories again once it ends", async () => {
		const calls = stubApi(
			routes(READ, {
				[`GET ${ADVISORIES}`]: [
					answered({ ...ADVISORIES_FIXTURE, latestRun: PENDING_RUN }),
					answered({
						...ADVISORIES_FIXTURE,
						latestRun: { ...SUCCEEDED_RUN, runId: PENDING_RUN.runId },
					}),
				],
				[`GET ${RUNS}/${PENDING_RUN.runId}`]: {
					status: 200,
					body: envelope({ ...SUCCEEDED_RUN, runId: PENDING_RUN.runId }),
				},
			})
		);
		await open();

		await waitFor(() => {
			expect(readsOf(calls)).toBe(2);
		});
		expect(
			calls.some((call) => call.path === `${RUNS}/${PENDING_RUN.runId}`)
		).toBe(true);
		expect(screen.queryByText("Checking your rules…")).not.toBeInTheDocument();
	});

	it("says a check is running while the daily job's check is open", async () => {
		stubApi(
			routes(READ, {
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
		expect(screen.getByRole("heading", { name: "Your rules" })).toBeVisible();
	});

	it("shows the model's other findings as cards under Also worth a look, counting its discrepancy to fix", async () => {
		stubApi(
			routes(READ, { [`GET ${ADVISORIES}`]: answered(WITH_CARDS_FIXTURE) })
		);
		await open();

		expect(
			await screen.findByRole("heading", { name: "Also worth a look 2" })
		).toBeVisible();
		expect(screen.getByText(DISCREPANCY_ADVISORY.headline!)).toBeVisible();
		expect(screen.getByText(OLDER_FINDING_ADVISORY.message!)).toBeVisible();
		expect(screen.getByRole("region", { name: "To fix" })).toHaveTextContent(
			"3"
		);
	});

	it("opens a related rule from its chip on the rule's own screen", async () => {
		const user = userEvent.setup();
		stubApi(
			routes(READ, { [`GET ${ADVISORIES}`]: answered(WITH_CARDS_FIXTURE) })
		);
		const opened = await open();

		await user.click(
			await screen.findByRole("link", {
				name: "Work policy · Rest between shifts",
			})
		);

		await waitFor(() => {
			expect(opened.router.state.location.pathname).toBe("/settings");
		});
		expect(opened.router.state.location.search).toEqual({
			section: "scheduling",
			rule: REST_BETWEEN_SHIFTS_RULE.ruleId,
		});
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
		[
			"no check yet",
			NOTHING_YET_FIXTURE,
			"The first check runs by itself once research finishes.",
		],
	] as const)("says when there is %s", async (_, advisories, words) => {
		stubApi(routes(READ, { [`GET ${ADVISORIES}`]: answered(advisories) }));
		await open();

		expect(await screen.findByText(words)).toBeVisible();
	});

	it("opens an advisory's source in a new tab, and shows no link that is not https", async () => {
		const user = userEvent.setup();
		stubApi(
			routes(READ, {
				[`GET ${ADVISORIES}`]: answered({
					...ADVISORIES_FIXTURE,
					advisories: [
						DISCREPANCY_ADVISORY,
						{
							...OLDER_FINDING_ADVISORY,
							regulation: {
								...DISCREPANCY_ADVISORY.regulation!,
								sourceUrl: "javascript:alert(1)",
							},
						},
					],
				}),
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

	it("shows the comparisons before any check, and none of the AI's sections", async () => {
		stubApi(
			routes(READ, {
				[`GET ${ADVISORIES}`]: answered({
					...NOTHING_YET_FIXTURE,
					comparisons: [BREAK_COMPARISON],
				}),
			})
		);
		await open();

		expect(
			await screen.findByRole("heading", { name: "Your rules" })
		).toBeVisible();
		expect(
			screen.getByText("The first check runs by itself once research finishes.")
		).toBeVisible();
		expect(screen.getByRole("region", { name: "To fix" })).toHaveTextContent(
			"1"
		);
	});

	it.each([
		[
			"no industry is set",
			{ ...NOTHING_YET_FIXTURE, industrySet: false },
			"Company profile",
		],
		[
			"research is in progress",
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
	] as const)(
		"shows Your rules when %s, above what the page says",
		async (_, advisories, words) => {
			stubApi(
				routes(READ, {
					[`GET ${ADVISORIES}`]: answered({
						...advisories,
						comparisons: [BREAK_COMPARISON],
					}),
				})
			);
			await open();

			expect(
				await screen.findByRole("heading", { name: "Your rules" })
			).toBeVisible();
			expect(screen.getByText(words, { exact: false })).toBeVisible();
		}
	);

	it("decides a rule that differs, moves it to Decided, and undoes it from there", async () => {
		const user = userEvent.setup();
		const decided = {
			...ADVISORIES_FIXTURE,
			comparisons: ADVISORIES_FIXTURE.comparisons.map((comparison) =>
				comparison.key === "BREAK_DURING_A_SHIFT"
					? { ...comparison, decision: LATER_DECISION }
					: comparison
			),
		};
		const calls = stubApi(
			routes(READ_AND_DECIDE, {
				[`GET ${ADVISORIES}`]: [
					answered(ADVISORIES_FIXTURE),
					answered(decided),
					answered(ADVISORIES_FIXTURE),
				],
				[`PUT ${DECISIONS}`]: {
					status: 200,
					body: envelope(LATER_DECISION),
				},
				[`DELETE ${DECISIONS}/${LATER_DECISION.decisionId}`]: { status: 204 },
			})
		);
		await open();

		await decide(user, "Breaks", "Later");

		await user.click(await screen.findByRole("button", { name: "1 decided" }));
		expect(calls.find((call) => call.method === "PUT")?.body).toEqual({
			subjectKey: BREAK_COMPARISON.subjectKey,
			decision: "LATER",
		});
		expect(screen.getByRole("region", { name: "To fix" })).toHaveTextContent(
			"1"
		);
		expect(screen.getByText("Later, until Jan 16, 2027")).toBeVisible();

		await user.click(
			screen.getByRole("button", { name: "Undo the decision on Breaks" })
		);

		await waitFor(() => {
			expect(readsOf(calls)).toBe(3);
		});
		expect(
			calls.some(
				(call) =>
					call.method === "DELETE" &&
					call.path === `${DECISIONS}/${LATER_DECISION.decisionId}`
			)
		).toBe(true);
	});

	it.each([
		[
			problemReply(400, "VALIDATION_FAILED"),
			"This item changed since the page loaded, so the page was read again.",
		],
		[
			problemReply(403, "AUTHORIZATION_DENIED"),
			"You can no longer decide on advisories.",
		],
	])("words a refused decision: %o", async (reply, words) => {
		const user = userEvent.setup();
		stubApi(routes(READ_AND_DECIDE, { [`PUT ${DECISIONS}`]: reply }));
		await open();

		await decide(user, "Breaks", "Not applicable to us");

		expect(await screen.findByRole("alert")).toHaveTextContent(words);
	});
});
