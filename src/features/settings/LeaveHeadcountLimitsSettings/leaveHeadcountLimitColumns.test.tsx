import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "i18next";
import { describe, expect, it, vi } from "vitest";
import "@/common/i18n";
import { DataTable } from "@/components/ui/DataTable";
import type { LeaveHeadcountLimit } from "@/features/leaveHeadcountLimits/api";
import {
	LEAVE_HEADCOUNT_LIMITS_FIXTURE,
	leaveHeadcountLimitFixture,
} from "@/features/leaveHeadcountLimits/fixtures";
import {
	leaveHeadcountLimitColumns,
	leaveHeadcountLimitRow,
	type LeaveHeadcountLimitColumnsOptions,
} from "@/features/settings/LeaveHeadcountLimitsSettings/leaveHeadcountLimitColumns";

const t = i18n.getFixedT("en");

const show = (
	options: Partial<LeaveHeadcountLimitColumnsOptions> = {},
	limits: Array<LeaveHeadcountLimit> = LEAVE_HEADCOUNT_LIMITS_FIXTURE.limits
): LeaveHeadcountLimitColumnsOptions => {
	const given: LeaveHeadcountLimitColumnsOptions = {
		language: "en-GB",
		canUpdate: true,
		onEdit: vi.fn(),
		onDelete: vi.fn(),
		...options,
	};
	render(
		<DataTable
			columns={leaveHeadcountLimitColumns(t, given)}
			data={limits.map((limit) => leaveHeadcountLimitRow(limit, t))}
			emptyState="None"
			getRowId={(limit) => limit.leaveHeadcountLimitId}
			label="Limits"
		/>
	);
	return given;
};

const rows = (): Array<HTMLElement> =>
	within(screen.getByRole("table", { name: "Limits" }))
		.getAllByRole("row")
		.slice(1);

describe("leaveHeadcountLimitColumns", () => {
	it("shows each limit's sentence, where, when, and what a full day does", () => {
		show();

		const [company, cook, christmas] = rows();
		expect(company).toHaveTextContent(
			"At most 6 people on leave on the same day."
		);
		expect(company).toHaveTextContent("Whole company");
		expect(company).toHaveTextContent("Always");
		expect(company).toHaveTextContent("Warns");
		expect(cook).toHaveTextContent("Cook: at most 2 on leave on the same day.");
		expect(cook).toHaveTextContent("Kitchen");
		expect(cook).toHaveTextContent("Blocks");
		expect(christmas).toHaveTextContent("No leave.");
		expect(christmas).toHaveTextContent("24 Dec to 26 Dec, every year");
	});

	it("edits and deletes a row the reader may change, and locks one they may not", async () => {
		const user = userEvent.setup();
		const { onEdit, onDelete } = show();
		const [company, cook] = rows();

		expect(
			within(company!).getByRole("img", {
				name: "Covers people you don’t manage",
			})
		).toBeVisible();
		expect(
			within(company!).queryByRole("button", { name: /^Edit/ })
		).toBeNull();

		await user.click(within(cook!).getByRole("button", { name: /^Edit Cook/ }));
		expect(onEdit).toHaveBeenCalledWith(
			expect.objectContaining({ leaveHeadcountLimitId: "lhl-cook" })
		);
		await user.click(
			within(cook!).getByRole("button", { name: /^More actions for Cook/ })
		);
		await user.click(screen.getByRole("menuitem", { name: "Delete" }));
		expect(onDelete).toHaveBeenCalledWith(
			expect.objectContaining({ leaveHeadcountLimitId: "lhl-cook" })
		);
	});

	it("only lists for a reader who may change nothing", () => {
		show({ canUpdate: false });
		expect(screen.queryByRole("columnheader", { name: "Actions" })).toBeNull();
		expect(screen.queryByRole("img")).toBeNull();
	});

	it("does not edit an action newer than the app, but can delete it", () => {
		show({}, [
			leaveHeadcountLimitFixture({ actionWhenLimitReached: "UNKNOWN" }),
		]);
		expect(screen.getByRole("button", { name: /^Edit/ })).toBeDisabled();
		expect(screen.getByRole("button", { name: /^More actions/ })).toBeEnabled();
	});
});
