import { describe, expect, it } from "vitest";
import {
	editDialogOf,
	linkedEditDialogOf,
} from "@/features/scheduling/constraints/constraintsTabDialog";
import {
	COMPANY_CONSTRAINT_FIXTURES,
	CONSTRAINT_FIXTURES,
} from "@/features/scheduling/constraints/fixtures";

/** Company rest, and Kitchen's Morning cover made stricter than it. */
const companyRest = COMPANY_CONSTRAINT_FIXTURES[0]!;
const cover = {
	...CONSTRAINT_FIXTURES[2]!,
	overridesConstraintId: companyRest.constraintId,
};
const items = [companyRest, cover];
const anyone = (): boolean => true;

describe("editDialogOf", () => {
	it("edits a replacement against the company constraint it replaces", () => {
		expect(editDialogOf(cover, items)).toEqual({
			kind: "edit",
			constraint: cover,
			replacing: companyRest,
		});
	});

	it("edits any other constraint on its own", () => {
		expect(editDialogOf(companyRest, items)).toEqual({
			kind: "edit",
			constraint: companyRest,
			replacing: undefined,
		});
	});
});

describe("linkedEditDialogOf", () => {
	it("opens the department constraint the URL names", () => {
		expect(linkedEditDialogOf(items, cover.constraintId, anyone)).toEqual(
			editDialogOf(cover, items)
		);
	});

	it.each([
		["no id is named", undefined, anyone],
		["the list does not hold the id", "not-listed", anyone],
		["it is the company's own", companyRest.constraintId, anyone],
		[
			"the person may not edit it",
			CONSTRAINT_FIXTURES[2]!.constraintId,
			(): boolean => false,
		],
	])("opens nothing when %s", (_, openRuleId, canEdit) => {
		expect(linkedEditDialogOf(items, openRuleId, canEdit)).toBeUndefined();
	});
});
