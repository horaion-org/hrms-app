import { describe, expect, it, vi } from "vitest";
import { ShiftNotSavedError, saveInOrder } from "@/features/sites/saveInOrder";

describe("saving a post's shifts in order", () => {
	it("saves each in turn", async () => {
		const save = vi.fn().mockResolvedValue(undefined);
		await saveInOrder(["Day", "Night"], (name) => name, save);
		expect(save.mock.calls).toEqual([["Day"], ["Night"]]);
	});

	it("stops at the first refusal, naming it and what is left from it", async () => {
		const refusal = new Error("refused");
		const save = vi
			.fn()
			.mockResolvedValueOnce(undefined)
			.mockRejectedValueOnce(refusal);
		const error = await saveInOrder(
			["Early", "Late", "Night"],
			(name) => name,
			save
		).catch((caught: unknown) => caught);
		expect(error).toBeInstanceOf(ShiftNotSavedError);
		expect(error).toMatchObject({
			shiftName: "Late",
			remaining: ["Late", "Night"],
			reason: refusal,
		});
		expect(save).toHaveBeenCalledTimes(2);
	});
});
