import { describe, expect, it } from "vitest";
import { rosterSiteCount } from "@/features/scheduling/roster/rosterSiteCount";

describe("rosterSiteCount", () => {
	it("counts the distinct sites of the post shifts", () => {
		expect(
			rosterSiteCount([
				{ group: "MBT", postId: "post-mbt-p01" },
				{ group: "MBT", postId: "post-mbt-p02" },
				{ group: "CBP", postId: "post-cbp-p01" },
			])
		).toBe(2);
	});

	it("leaves out shifts that belong to no post", () => {
		expect(
			rosterSiteCount([
				{ group: "MBT", postId: "post-mbt-p01" },
				{ group: "Front desk", postId: null },
			])
		).toBe(1);
		expect(rosterSiteCount([])).toBe(0);
	});
});
