import { createInstance, type TFunction } from "i18next";
import { beforeAll, describe, expect, it } from "vitest";
import en from "@/assets/locales/en/translations.json";
import type { GradeSummary } from "@/common/schemas";
import { gradeLadderFixture, gradeSummaryOf } from "@/features/grades/fixtures";
import { licenceFixture } from "@/features/skills/fixtures";
import {
	requirementBody,
	requirementLabel,
	requirementSchema,
	requirementValueOf,
	withGradeAndAbove,
} from "@/features/skills/skillRequirement";

let t: TFunction;
beforeAll(async () => {
	const i18n = createInstance();
	await i18n.init({ lng: "en", resources: { en: { translation: en } } });
	t = i18n.t;
});

const ladder = gradeLadderFixture().map(gradeSummaryOf);
const [so, sso, ss] = ladder as [GradeSummary, GradeSummary, GradeSummary];

describe("this grade and above", () => {
	it("ticks the chosen grade and every one ranked above it, keeping those already ticked", () => {
		expect(withGradeAndAbove(["grade-so"], ladder, "grade-ss")).toEqual([
			"grade-so",
			"grade-ss",
			"grade-sss",
			"grade-cso",
		]);
	});

	it("leaves the ticks alone for a grade no longer offered", () => {
		expect(withGradeAndAbove(["grade-so"], ladder, "grade-gone")).toEqual([
			"grade-so",
		]);
	});
});

describe("a requirement as the form holds it", () => {
	it("starts from the skill's requirement, or nobody", () => {
		expect(requirementValueOf()).toEqual({
			requiredFor: "NOBODY",
			gradeIds: [],
			from: "",
			fromAge: "",
		});
		expect(
			requirementValueOf(
				licenceFixture({
					requiredFor: "GRADES",
					requiredGrades: [sso],
					requiredFrom: "2026-09-01",
					requiredFromAge: 60,
				})
			)
		).toEqual({
			requiredFor: "GRADES",
			gradeIds: ["grade-sso"],
			from: "2026-09-01",
			fromAge: "60",
		});
		expect(
			requirementValueOf(licenceFixture({ requiredFor: "UNKNOWN" }))
		).toMatchObject({ requiredFor: "NOBODY" });
	});

	it("sends grades only for chosen grades, and a day or age only when someone must hold it", () => {
		expect(
			requirementBody({
				requiredFor: "EVERYONE",
				gradeIds: ["grade-so"],
				from: "2026-09-01",
				fromAge: " 60 ",
			})
		).toEqual({
			requiredFor: "EVERYONE",
			requiredGradeIds: [],
			requiredFrom: "2026-09-01",
			requiredFromAge: 60,
		});
		expect(
			requirementBody({
				requiredFor: "NOBODY",
				gradeIds: ["grade-so"],
				from: "2026-09-01",
				fromAge: "60",
			})
		).toEqual({
			requiredFor: "NOBODY",
			requiredGradeIds: [],
			requiredFrom: null,
			requiredFromAge: null,
		});
	});

	it("asks for a grade when chosen grades has none, and an age from 1 to 99", () => {
		const schema = requirementSchema(t);
		const none = { requiredFor: "GRADES", gradeIds: [], from: "", fromAge: "" };
		expect(schema.safeParse(none).error?.issues[0]?.message).toBe(
			"Choose at least one grade."
		);
		expect(
			schema.safeParse({ ...none, gradeIds: ["grade-so"], fromAge: "100" })
				.error?.issues[0]?.message
		).toBe("Use an age from 1 to 99, or leave it empty.");
		expect(
			schema.safeParse({ ...none, gradeIds: ["grade-so"], fromAge: "18" })
				.success
		).toBe(true);
	});
});

describe("a requirement in a few words", () => {
	it("says who must hold it", () => {
		expect(requirementLabel(licenceFixture(), t)).toBe("—");
		expect(
			requirementLabel(licenceFixture({ requiredFor: "EVERYONE" }), t)
		).toBe("Everyone");
		expect(
			requirementLabel(
				licenceFixture({ requiredFor: "EVERYONE", requiredFromAge: 60 }),
				t
			)
		).toBe("60+");
		expect(
			requirementLabel(
				licenceFixture({
					requiredFor: "GRADES",
					requiredGrades: [so, ss],
				}),
				t
			)
		).toBe("SO, SS");
	});
});
