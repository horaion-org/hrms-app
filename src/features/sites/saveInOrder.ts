/** A shift of a post that the API refused, with those still to save from it on. */
export class ShiftNotSavedError<T> extends Error {
	public override name = "ShiftNotSavedError";
	public readonly shiftName: string;
	public readonly remaining: Array<T>;
	public readonly reason: unknown;

	public constructor({
		message,
		...options
	}: {
		message: string;
		shiftName: string;
		remaining: Array<T>;
		reason: unknown;
	}) {
		super(message);
		this.shiftName = options.shiftName;
		this.remaining = options.remaining;
		this.reason = options.reason;
	}
}

/**
 * Saves each item in order, one call at a time. The first refusal stops the
 * rest and throws `ShiftNotSavedError` with it and every item not yet saved,
 * so "Try the rest again" can carry on from there.
 */
export const saveInOrder = async <T>(
	items: ReadonlyArray<T>,
	nameOf: (item: T) => string,
	save: (item: T) => Promise<unknown>
): Promise<void> => {
	for (const [index, item] of items.entries()) {
		try {
			// One at a time, in order: the next shift is sent only once this one is saved.
			// eslint-disable-next-line no-await-in-loop
			await save(item);
		} catch (reason) {
			throw new ShiftNotSavedError({
				message: `Shift ${nameOf(item)} was not saved`,
				shiftName: nameOf(item),
				remaining: items.slice(index),
				reason,
			});
		}
	}
};
