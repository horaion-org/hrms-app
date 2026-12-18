import { createInstance } from "i18next";
import { describe, expect, it } from "vitest";
import en from "@/assets/locales/en/translations.json";
import es from "@/assets/locales/es/translations.json";
import { CLEARANCE_PROBLEM_KINDS } from "@/features/skills/api";
import { clearanceProblemLabelKey } from "@/features/skills/clearanceWords";

describe("clearance problem labels", () => {
	it.each(["en", "es"] as const)(
		"give every kind a label in %s",
		async (language) => {
			const i18n = createInstance();
			await i18n.init({
				lng: language,
				resources: { en: { translation: en }, es: { translation: es } },
			});
			for (const kind of CLEARANCE_PROBLEM_KINDS)
				expect(
					i18n.exists(clearanceProblemLabelKey(kind), { lng: language })
				).toBe(true);
		}
	);

	it("say a reason in a short phrase", async () => {
		const i18n = createInstance();
		await i18n.init({ lng: "en", resources: { en: { translation: en } } });
		expect(i18n.t(clearanceProblemLabelKey("REQUIRED_SKILL_EXPIRED"))).toBe(
			"Expired"
		);
		expect(i18n.t(clearanceProblemLabelKey("AGE_UNKNOWN"))).toBe(
			"Date of birth not recorded"
		);
	});
});
