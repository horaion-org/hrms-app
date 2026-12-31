import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	type RenderResult,
	render as renderPlain,
	screen,
	waitFor,
} from "@testing-library/react";
import dayjs from "dayjs";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { I18nextProvider } from "react-i18next";
import { configureApiClient, resetApiClient } from "@/common/api-client";
import { envelope, problemReply, stubApi } from "@/common/testing/stubApi";
import { authTestI18n } from "@/features/auth/testingI18n";
import { approvalKeys } from "@/features/approvals/api";
import { leaveOptionsQuery, rosteredDaysQuery } from "@/features/leave/api";
import { leaveAtHrInstanceFixture } from "@/features/approvals/fixtures";
import {
	LEAVE_FIXTURES,
	LEAVE_TYPE_FIXTURES,
	leaveAtStepFixture,
	partDayLeaveFixture,
	requestHeadcountLimitDayFixture,
} from "@/features/leave/fixtures";
import { requestHeadcountLimitDaysQuery } from "@/features/leave/leaveHeadcountLimitDays";
import {
	LeaveRequestDialog,
	type LeaveApplyFormInput,
	type LeaveReview,
} from "@/features/leave/LeaveRequestDialog";
import type { LeaveRequest } from "@/features/leave/types";

/** The dialog reads rostered days, and an approval's steps, through the query cache. */
const render = (
	ui: ReactElement,
	client: QueryClient = new QueryClient()
): RenderResult => {
	return renderPlain(ui, {
		wrapper: ({ children }) => (
			<QueryClientProvider client={client}>{children}</QueryClientProvider>
		),
	});
};

/** A reviewer whose turn it is, who does not read the approval's steps; `overrides` replace any part. */
const reviewWith = (overrides: Partial<LeaveReview> = {}): LeaveReview => ({
	canReview: true,
	readsApprovalSteps: false,
	busy: false,
	onApprove: vi.fn(),
	onReject: vi.fn(),
	...overrides,
});

/** An application; the form reads its leave types itself. `overrides` replace any part. */
const applyFormWith = (
	overrides: Partial<LeaveApplyFormInput> = {}
): LeaveApplyFormInput => ({
	busy: false,
	onCreate: vi.fn(),
	...overrides,
});

/** The company the apply form reads leave types and rostered days in. */
const APPLY_LIFECYCLE = { companyId: "c-1", own: false, onDone: vi.fn() };

/** A cache holding the leave types that apply to the caller and to Aisha, and an empty roster today. */
const applyClient = (): QueryClient => {
	const client = new QueryClient();
	const today = dayjs().format("YYYY-MM-DD");
	for (const memberId of [undefined, "m-aisha"]) {
		client.setQueryData(leaveOptionsQuery("c-1", memberId).queryKey, {
			leaveTypes: LEAVE_TYPE_FIXTURES,
		});
		client.setQueryData(
			rosteredDaysQuery("c-1", { start: today, end: today }, memberId).queryKey,
			[]
		);
	}
	return client;
};

const pending = LEAVE_FIXTURES[1]!;
/** Before the pending request's first day, so approving it needs no comment. */
const BEFORE_THE_LEAVE = "2026-05-01";
/** After the pending request's first day: approving it corrects history, so it needs a comment. */
const AFTER_THE_LEAVE_STARTED = "2026-06-01";
const employees = {
	search: "",
	onSearch: vi.fn(),
	options: [
		{
			membershipId: "m-aisha",
			displayName: "Aisha Rahman",
			employeeCode: "EMP-10517",
		},
	],
};

it("says under an empty rejection reason what to enter, not the browser's bubble", async () => {
	const user = userEvent.setup();
	const onReject = vi.fn();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				mode="reject"
				request={pending}
				review={reviewWith({ onReject })}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	const reason = screen.getByRole("textbox", { name: "Reason for rejection" });
	expect(reason.closest("form")).toHaveAttribute("novalidate");
	await user.click(screen.getByRole("button", { name: "Confirm rejection" }));
	expect(onReject).not.toHaveBeenCalled();
	expect(reason).toHaveAccessibleDescription("Enter a reason for rejection.");
});

it("requires a meaningful rejection reason and returns to review when cancelled", async () => {
	const user = userEvent.setup();
	const onReject = vi.fn();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				request={pending}
				review={reviewWith({ onReject })}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	expect(screen.getByText("Moses Lee")).toBeInTheDocument();
	await user.click(screen.getByRole("button", { name: "Reject" }));
	const reason = screen.getByRole("textbox", { name: "Reason for rejection" });
	expect(reason).toHaveAttribute("maxLength", "2000");
	await user.type(reason, "   ");
	expect(screen.getByRole("button", { name: "Confirm rejection" })).toHaveClass(
		"bg-error-600"
	);
	await user.click(screen.getByRole("button", { name: "Confirm rejection" }));
	expect(screen.getByRole("alert")).toHaveTextContent("Enter a reason");
	expect(onReject).not.toHaveBeenCalled();
	await user.click(screen.getByRole("button", { name: "Cancel" }));
	expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
	await user.click(screen.getByRole("button", { name: "Reject" }));
	await user.type(screen.getByRole("textbox"), "Coverage needed  ");
	await user.click(screen.getByRole("button", { name: "Confirm rejection" }));
	expect(onReject).toHaveBeenCalledWith(pending, "Coverage needed");
});

it("confirms an approval with an optional trimmed comment and returns to review when cancelled", async () => {
	const user = userEvent.setup();
	const onApprove = vi.fn<LeaveReview["onApprove"]>();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				request={pending}
				review={reviewWith({ onApprove })}
				today={BEFORE_THE_LEAVE}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	await user.click(screen.getByRole("button", { name: "Approve" }));
	expect(onApprove).not.toHaveBeenCalled();
	const comment = screen.getByRole("textbox", { name: "Comment (optional)" });
	expect(comment).not.toBeRequired();
	expect(comment).toHaveAttribute("maxLength", "2000");
	await user.click(screen.getByRole("button", { name: "Cancel" }));
	expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
	expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
	await user.click(screen.getByRole("button", { name: "Approve" }));
	await user.click(screen.getByRole("button", { name: "Confirm approval" }));
	expect(onApprove).toHaveBeenLastCalledWith(pending, "", false);
	await user.type(
		screen.getByRole("textbox", { name: "Comment (optional)" }),
		"  Enjoy the break. "
	);
	await user.click(screen.getByRole("button", { name: "Confirm approval" }));
	expect(onApprove).toHaveBeenLastCalledWith(
		pending,
		"Enjoy the break.",
		false
	);
});

/**
 * Presses a button as a browser does: React redraws before the browser runs
 * the button's own action, so a button redrawn in place as an enabled submit
 * submits its form with the same press.
 */
const pressAsBrowser = async (
	user: ReturnType<typeof userEvent.setup>,
	button: HTMLElement
): Promise<void> => {
	await user.click(button);
	if (
		button instanceof HTMLButtonElement &&
		button.isConnected &&
		button.type === "submit" &&
		!button.disabled
	)
		button.form?.requestSubmit();
};

it("opens each decision's confirmation step on its first press without deciding, and decides only on Confirm", async () => {
	const user = userEvent.setup();
	const onApprove = vi.fn<LeaveReview["onApprove"]>();
	const onReject = vi.fn<LeaveReview["onReject"]>();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				request={pending}
				review={reviewWith({ onApprove, onReject })}
				today={BEFORE_THE_LEAVE}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	await pressAsBrowser(user, screen.getByRole("button", { name: "Approve" }));
	expect(onApprove).not.toHaveBeenCalled();
	expect(
		screen.getByRole("textbox", { name: "Comment (optional)" })
	).toBeInTheDocument();
	await user.click(screen.getByRole("button", { name: "Confirm approval" }));
	expect(onApprove).toHaveBeenCalledOnce();
	await user.click(screen.getByRole("button", { name: "Cancel" }));
	await pressAsBrowser(user, screen.getByRole("button", { name: "Reject" }));
	expect(onReject).not.toHaveBeenCalled();
	expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	expect(
		screen.getByRole("textbox", { name: "Reason for rejection" })
	).toBeInTheDocument();
});

it("asks for a comment before approving leave that started before today, then sends it", async () => {
	const user = userEvent.setup();
	const onApprove = vi.fn<LeaveReview["onApprove"]>();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				mode="approve"
				request={pending}
				review={reviewWith({ onApprove })}
				today={AFTER_THE_LEAVE_STARTED}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	const comment = screen.getByRole("textbox", { name: "Comment" });
	expect(comment).toBeRequired();
	expect(
		screen.getByText(
			"This leave includes days before today, so say why. The employee will see this."
		)
	).toBeInTheDocument();
	// Blank passes the browser's required check; the dialog's own check catches it.
	await user.type(comment, "   ");
	await user.click(screen.getByRole("button", { name: "Confirm approval" }));
	expect(onApprove).not.toHaveBeenCalled();
	expect(comment).toHaveAccessibleDescription(
		"Enter a comment: this leave includes days before today."
	);
	await user.clear(comment);
	await user.type(comment, " Approved after the fact. ");
	await user.click(screen.getByRole("button", { name: "Confirm approval" }));
	expect(onApprove).toHaveBeenLastCalledWith(
		pending,
		"Approved after the fact.",
		false
	);
});

it("opens at the approval step and shows a refused comment on its field", () => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				mode="approve"
				request={pending}
				today={BEFORE_THE_LEAVE}
				review={reviewWith({
					refusal: {
						fields: { comment: "Enter a comment of up to 2,000 characters." },
						refreshMembers: false,
					},
				})}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	expect(
		screen.getByRole("button", { name: "Confirm approval" })
	).toBeInTheDocument();
	expect(
		screen.getByRole("textbox", { name: "Comment (optional)" })
	).toHaveAccessibleDescription("Enter a comment of up to 2,000 characters.");
});

it("shows an approved request's comment", () => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog request={LEAVE_FIXTURES[3]} onClose={vi.fn()} />
		</I18nextProvider>
	);
	expect(
		screen.getByText("Approval comment").nextElementSibling
	).toHaveTextContent("Enjoy the break.");
});

it("offers no decision to someone who may not decide, and shows a rejected request's reason and reviewer", () => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog request={pending} onClose={vi.fn()} />
		</I18nextProvider>
	);
	expect(
		screen.queryByRole("button", { name: "Reject" })
	).not.toBeInTheDocument();
	expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				request={LEAVE_FIXTURES[2]}
				review={reviewWith()}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	expect(
		screen.getByText("Coverage needed for the team event.")
	).toBeInTheDocument();
	expect(screen.getAllByText("Moses Lee")).not.toHaveLength(0);
	expect(
		screen.queryByRole("button", { name: "Approve" })
	).not.toBeInTheDocument();
});

it("applies for the chosen employee with the chosen type and dates, and shows a refusal where it landed", async () => {
	const user = userEvent.setup();
	const onCreate = vi.fn();
	const view = render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				lifecycle={APPLY_LIFECYCLE}
				mode="apply"
				applyForm={applyFormWith({
					employees,
					onCreate,
				})}
				onClose={vi.fn()}
			/>
		</I18nextProvider>,
		applyClient()
	);
	expect(screen.getByRole("button", { name: "Submit request" })).toBeDisabled();
	await user.type(
		screen.getByRole("searchbox", { name: "Search employees" }),
		"Ai"
	);
	expect(employees.onSearch).toHaveBeenCalledWith("A");
	await user.click(screen.getByRole("button", { name: "Employee" }));
	await user.click(
		screen.getByRole("option", { name: "Aisha Rahman EMP-10517" })
	);
	await user.click(screen.getByRole("button", { name: "Type" }));
	await user.click(screen.getByRole("option", { name: "Sick leave" }));
	await user.click(screen.getByRole("button", { name: "Submit request" }));
	expect(onCreate).toHaveBeenCalledWith(
		"m-aisha",
		expect.objectContaining({ leaveType: "SICK" })
	);
	view.rerender(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				lifecycle={APPLY_LIFECYCLE}
				mode="apply"
				applyForm={applyFormWith({
					employees,
					refusal: {
						fields: {
							endDate: "They already have leave on one of these days.",
						},
						refreshMembers: false,
					},
					onCreate,
				})}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	expect(screen.getByRole("alert")).toHaveTextContent(
		"They already have leave on one of these days."
	);
});

it("applies for the caller themself when no employees are offered", async () => {
	const user = userEvent.setup();
	const onCreate = vi.fn();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				applyForm={applyFormWith({ onCreate })}
				lifecycle={APPLY_LIFECYCLE}
				mode="apply"
				onClose={vi.fn()}
			/>
		</I18nextProvider>,
		applyClient()
	);
	expect(
		screen.getByRole("dialog", { name: "Apply for leave" })
	).toBeInTheDocument();
	expect(
		screen.queryByRole("searchbox", { name: "Search employees" })
	).not.toBeInTheDocument();
	await user.click(screen.getByRole("button", { name: "Submit request" }));
	expect(onCreate).toHaveBeenCalledWith(
		null,
		expect.objectContaining({ leaveType: "ANNUAL" })
	);
});

it("sends trimmed remarks, counts them as they are typed, and leaves them out when empty", async () => {
	const user = userEvent.setup();
	const onCreate = vi.fn<LeaveApplyFormInput["onCreate"]>();
	const view = render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				applyForm={applyFormWith({ onCreate })}
				lifecycle={APPLY_LIFECYCLE}
				mode="apply"
				onClose={vi.fn()}
			/>
		</I18nextProvider>,
		applyClient()
	);
	const remarks = screen.getByRole("textbox", { name: "Remarks (optional)" });
	expect(remarks).toHaveAttribute("maxLength", "1000");
	expect(screen.getByText("0/1000")).toBeInTheDocument();
	await user.click(screen.getByRole("button", { name: "Submit request" }));
	expect(onCreate.mock.lastCall?.[1]).not.toHaveProperty("notes");
	await user.type(remarks, "  Back on Friday. ");
	expect(screen.getByText("18/1000")).toBeInTheDocument();
	await user.click(screen.getByRole("button", { name: "Submit request" }));
	expect(onCreate).toHaveBeenLastCalledWith(
		null,
		expect.objectContaining({ notes: "Back on Friday." })
	);
	view.rerender(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				lifecycle={APPLY_LIFECYCLE}
				mode="apply"
				applyForm={applyFormWith({
					refusal: {
						fields: { notes: "Use 1,000 characters or fewer." },
						refreshMembers: false,
					},
					onCreate,
				})}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	expect(screen.getByRole("alert")).toHaveTextContent(
		"Use 1,000 characters or fewer."
	);
	expect(
		screen.getByRole("textbox", { name: "Remarks (optional)" })
	).toHaveAccessibleDescription("Use 1,000 characters or fewer.");
});

it("shows the request's remarks with their line breaks, and no Remarks row when the API sends none", () => {
	const view = render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog request={pending} onClose={vi.fn()} />
		</I18nextProvider>
	);
	expect(screen.getByText("Remarks")).toBeInTheDocument();
	expect(
		screen.getByText(/Handover notes are with Ben\.\s+Back on Friday\./)
	).toHaveClass("whitespace-pre-line");
	view.rerender(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog request={LEAVE_FIXTURES[0]} onClose={vi.fn()} />
		</I18nextProvider>
	);
	// Remarks are withheld from people who may not read them, so absent remarks leave no row behind.
	expect(screen.queryByText("Remarks")).not.toBeInTheDocument();
});

it("shows no reason row for a rejected request whose reason the API withholds", () => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				request={{ ...LEAVE_FIXTURES[2]!, rejectionReason: null }}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	expect(screen.getByText("Rejected")).toBeInTheDocument();
	expect(screen.queryByText("Reason for rejection")).not.toBeInTheDocument();
});

it("offers the company's applicable leave types grouped by how they are counted", async () => {
	const user = userEvent.setup();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				applyForm={applyFormWith()}
				lifecycle={APPLY_LIFECYCLE}
				mode="apply"
				onClose={vi.fn()}
			/>
		</I18nextProvider>,
		applyClient()
	);
	const type = screen.getByRole("button", { name: "Type" });
	expect(type).toHaveTextContent("Annual leave");
	await user.click(type);
	expect(
		screen.getAllByRole("group").map((group) => group.firstChild?.textContent)
	).toEqual(["Yearly allowance", "Per occasion", "No allowance"]);
	expect(screen.getByRole("group", { name: "Per occasion" })).toContainElement(
		screen.getByRole("option", { name: "Paternity leave" })
	);
	expect(
		screen.queryByRole("option", { name: "Day off" })
	).not.toBeInTheDocument();
});

it("asks for a reason when the chosen leave type requires one, and sends it as remarks", async () => {
	const user = userEvent.setup();
	const onCreate = vi.fn<LeaveApplyFormInput["onCreate"]>();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				applyForm={applyFormWith({ onCreate })}
				lifecycle={APPLY_LIFECYCLE}
				mode="apply"
				onClose={vi.fn()}
			/>
		</I18nextProvider>,
		applyClient()
	);
	await user.type(
		screen.getByRole("textbox", { name: "Remarks (optional)" }),
		" "
	);
	await user.click(screen.getByRole("button", { name: "Type" }));
	await user.click(screen.getByRole("option", { name: "Other" }));
	const reason = screen.getByRole("textbox", { name: "Reason" });
	expect(reason).toBeRequired();
	expect(reason.closest("form")).toHaveAttribute("novalidate");
	expect(reason).toHaveAttribute("placeholder", "What is this leave for?");
	expect(reason).toHaveAccessibleDescription(
		"Say what this leave is for. Reviewers of this request can read it."
	);
	await user.click(screen.getByRole("button", { name: "Submit request" }));
	expect(onCreate).not.toHaveBeenCalled();
	expect(reason).toHaveAccessibleDescription("Enter what this leave is for.");
	await user.type(reason, "Jury service");
	expect(reason).not.toHaveAccessibleDescription(
		"Enter what this leave is for."
	);
	await user.click(screen.getByRole("button", { name: "Submit request" }));
	expect(onCreate).toHaveBeenCalledWith(
		null,
		expect.objectContaining({ leaveType: "OTHER", notes: "Jury service" })
	);
	await user.click(screen.getByRole("button", { name: "Type" }));
	await user.click(screen.getByRole("option", { name: "Annual leave" }));
	expect(
		screen.getByRole("textbox", { name: "Remarks (optional)" })
	).toHaveValue(" Jury service");
});

it("shows a refused leave type on the type field", () => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				lifecycle={APPLY_LIFECYCLE}
				mode="apply"
				applyForm={applyFormWith({
					refusal: {
						fields: {
							type: "This leave type is no longer offered. Choose another.",
						},
						refreshMembers: false,
					},
				})}
				onClose={vi.fn()}
			/>
		</I18nextProvider>,
		applyClient()
	);
	expect(
		screen.getByRole("button", { name: "Type" })
	).toHaveAccessibleDescription(
		"This leave type is no longer offered. Choose another."
	);
});

it("cannot submit before the company's leave types arrive", () => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				applyForm={applyFormWith()}
				mode="apply"
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	expect(screen.getByRole("button", { name: "Submit request" })).toBeDisabled();
});

it("shows a reviewer who reads approvals the steps of a request under a flow, and who decided them", () => {
	const client = new QueryClient();
	client.setQueryData(
		approvalKeys.instance("c-1", "ai-leave"),
		leaveAtHrInstanceFixture()
	);
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				lifecycle={{ companyId: "c-1", own: false, onDone: vi.fn() }}
				request={leaveAtStepFixture(2)}
				review={reviewWith({ readsApprovalSteps: true })}
				onClose={vi.fn()}
			/>
		</I18nextProvider>,
		client
	);
	const approval = screen.getByRole("region", { name: "Approval" });
	expect(approval).toHaveTextContent("Manager");
	expect(approval).toHaveTextContent("Siti Rahman");
	expect(approval).toHaveTextContent("Covered by Ahmad on Sat.");
	expect(approval).toHaveTextContent("HR");
});

it("shows the member only the step their own request waits on", () => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				lifecycle={{ companyId: "c-1", own: true, onDone: vi.fn() }}
				request={leaveAtStepFixture(1)}
				review={reviewWith({ canReview: false, readsApprovalSteps: true })}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	expect(screen.getByRole("region", { name: "Approval" })).toHaveTextContent(
		"Waiting for approval · step 1 of 2 (Manager)"
	);
	expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
});

it("asks no comment for past leave at a step before the last, and keeps the approval route's limit", async () => {
	const user = userEvent.setup();
	const onApprove = vi.fn();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				request={leaveAtStepFixture(1)}
				review={reviewWith({ onApprove })}
				today={AFTER_THE_LEAVE_STARTED}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	await user.click(screen.getByRole("button", { name: "Approve" }));
	expect(
		screen.getByRole("textbox", { name: "Comment (optional)" })
	).toHaveAttribute("maxlength", "500");
	await user.click(screen.getByRole("button", { name: "Confirm approval" }));
	expect(onApprove).toHaveBeenCalledWith(leaveAtStepFixture(1), "", false);
});

it("asks the comment for past leave at the last step, as a single review does", async () => {
	const user = userEvent.setup();
	const onApprove = vi.fn();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				request={leaveAtStepFixture(2)}
				review={reviewWith({ onApprove })}
				today={AFTER_THE_LEAVE_STARTED}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	await user.click(screen.getByRole("button", { name: "Approve" }));
	expect(screen.getByRole("textbox", { name: "Comment" })).toBeRequired();
	await user.click(screen.getByRole("button", { name: "Confirm approval" }));
	expect(onApprove).not.toHaveBeenCalled();
});

it("keeps the approval route's limit on a rejection reason at a flow's step", async () => {
	const user = userEvent.setup();
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				request={leaveAtStepFixture(1)}
				review={reviewWith()}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	await user.click(screen.getByRole("button", { name: "Reject" }));
	expect(
		screen.getByRole("textbox", { name: "Reason for rejection" })
	).toHaveAttribute("maxLength", "500");
});

it("asks what approving a part day with no shift that day would do, sending its times and choice", async () => {
	const user = userEvent.setup();
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
	const calls = stubApi({
		"GET /api/v1/companies/c-1/member-profiles/m-aisha/leave-requests/rostered-days":
			{ status: 200, body: envelope([]) },
	});
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				lifecycle={{ companyId: "c-1", own: false, onDone: vi.fn() }}
				request={partDayLeaveFixture({ allowsShiftSameDay: false })}
				review={reviewWith()}
				today={BEFORE_THE_LEAVE}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);

	await user.click(screen.getByRole("button", { name: "Approve" }));

	await waitFor(() => {
		const read = calls.find((call) => call.path.endsWith("/rostered-days"));
		expect(Object.fromEntries(new URLSearchParams(read?.search))).toMatchObject(
			{
				startTime: "09:00",
				endTime: "13:00",
				allowsShiftSameDay: "false",
			}
		);
	});
	resetApiClient();
	vi.unstubAllGlobals();
});

/** The dialog for a reviewer, with the request's days against the limits already read and nobody rostered. */
const renderAgainstLimit = (
	request: LeaveRequest,
	{
		over = true,
		mode = "approve",
		own = false,
		today = BEFORE_THE_LEAVE,
		onApprove = vi.fn<LeaveReview["onApprove"]>(),
	}: {
		over?: boolean;
		mode?: "view" | "approve" | "reject";
		own?: boolean;
		today?: string;
		onApprove?: LeaveReview["onApprove"];
	} = {}
): void => {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false, staleTime: Infinity } },
	});
	client.setQueryData(
		requestHeadcountLimitDaysQuery(
			"c-1",
			request.membershipId,
			request.leaveRequestId
		).queryKey,
		[requestHeadcountLimitDayFixture({ date: request.startDate, over })]
	);
	client.setQueryData(
		rosteredDaysQuery(
			"c-1",
			{ start: request.startDate, end: request.endDate },
			request.membershipId
		).queryKey,
		[]
	);
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				lifecycle={{ companyId: "c-1", own, onDone: vi.fn() }}
				mode={mode}
				request={request}
				review={reviewWith({ onApprove })}
				today={today}
				onClose={vi.fn()}
			/>
		</I18nextProvider>,
		client
	);
};
const limitWarning = (): HTMLElement | null =>
	screen.queryByText(/^Over the limit on/);

it.each([
	["in one review", pending],
	["at the last step of a flow", leaveAtStepFixture(2)],
])(
	"needs a comment to approve over a headcount limit %s, then sends it",
	async (_, request) => {
		const user = userEvent.setup();
		const onApprove = vi.fn<LeaveReview["onApprove"]>();
		renderAgainstLimit(request, { onApprove });

		expect(limitWarning()).toBeVisible();
		const comment = screen.getByRole("textbox", { name: "Comment" });
		expect(comment).toBeRequired();
		expect(screen.getByText("Needed to approve over the limit.")).toBeVisible();
		await user.type(comment, "   ");
		await user.click(screen.getByRole("button", { name: "Approve anyway" }));
		expect(onApprove).not.toHaveBeenCalled();
		expect(comment).toHaveAccessibleDescription(
			"Add a comment to approve over the limit."
		);

		await user.clear(comment);
		await user.type(comment, "Cover arranged");
		await user.click(screen.getByRole("button", { name: "Approve anyway" }));
		expect(onApprove).toHaveBeenCalledWith(request, "Cover arranged", false);
	}
);

it("asks nothing more when every day fits the headcount limit", () => {
	renderAgainstLimit(pending, { over: false });

	expect(limitWarning()).toBeNull();
	expect(
		screen.getByRole("textbox", { name: "Comment (optional)" })
	).not.toBeRequired();
	expect(
		screen.getByRole("button", { name: "Confirm approval" })
	).toBeEnabled();
});

it("shows the days over a headcount limit before a flow's last step, and asks no comment there", () => {
	renderAgainstLimit(leaveAtStepFixture(1));

	expect(limitWarning()).toBeVisible();
	expect(
		screen.getByRole("textbox", { name: "Comment (optional)" })
	).not.toBeRequired();
	expect(
		screen.getByRole("button", { name: "Confirm approval" })
	).toBeEnabled();
});

it("shows the days over a headcount limit while reading the request, and not while rejecting it", async () => {
	const user = userEvent.setup();
	renderAgainstLimit(pending, { mode: "view" });
	expect(limitWarning()).toBeVisible();

	await user.click(screen.getByRole("button", { name: "Reject" }));

	expect(limitWarning()).toBeNull();
	expect(
		screen.getByRole("button", { name: "Confirm rejection" })
	).toBeEnabled();
});

it("keeps the past-days hint when the leave is also over a headcount limit", () => {
	renderAgainstLimit(pending, { today: AFTER_THE_LEAVE_STARTED });

	expect(
		screen.getByText(/^This leave includes days before today/)
	).toBeVisible();
	expect(screen.queryByText("Needed to approve over the limit.")).toBeNull();
	expect(screen.getByRole("button", { name: "Approve anyway" })).toBeVisible();
});

it("never shows a member their own request against the headcount limit", () => {
	renderAgainstLimit(pending, { mode: "view", own: true });

	expect(limitWarning()).toBeNull();
});

it("lets an approval be confirmed when its headcount limit days cannot be read", async () => {
	configureApiClient({
		accessToken: () => Promise.resolve("test-pass"),
		renew: () => Promise.resolve({ kind: "expired" }),
		onUnauthenticated: () => {},
	});
	const requestPath = `/api/v1/companies/c-1/member-profiles/${pending.membershipId}/leave-requests`;
	const calls = stubApi({
		[`GET ${requestPath}/rostered-days`]: { status: 200, body: envelope([]) },
		[`GET ${requestPath}/${pending.leaveRequestId}/headcount-limit-days`]:
			problemReply(400, "BROKEN"),
	});
	render(
		<I18nextProvider i18n={authTestI18n}>
			<LeaveRequestDialog
				lifecycle={{ companyId: "c-1", own: false, onDone: vi.fn() }}
				mode="approve"
				request={pending}
				review={reviewWith()}
				today={BEFORE_THE_LEAVE}
				onClose={vi.fn()}
			/>
		</I18nextProvider>
	);
	const confirm = screen.getByRole("button", { name: "Confirm approval" });
	expect(confirm).toBeDisabled();

	await waitFor(() => {
		expect(confirm).toBeEnabled();
	});
	expect(
		calls.some((call) => call.path.endsWith("/headcount-limit-days"))
	).toBe(true);
	resetApiClient();
	vi.unstubAllGlobals();
});
