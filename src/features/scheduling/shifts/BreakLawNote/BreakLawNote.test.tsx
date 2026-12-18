import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import type { BreakLaw } from "@/features/advisories/breakLaw";
import { authTestI18n } from "@/features/auth/testingI18n";
import {
	BreakLawNote,
	type BreakLawNoteProps,
} from "@/features/scheduling/shifts/BreakLawNote";

const LAW: BreakLaw = {
	hours: 6,
	sourceUrl: "https://www.mom.gov.sg/employment-practices/hours-of-work",
};

const show = (shift: BreakLawNoteProps["shift"], breakLaw = LAW): void => {
	render(
		<I18nextProvider i18n={authTestI18n}>
			<BreakLawNote breakLaw={breakLaw} shift={shift} />
		</I18nextProvider>
	);
};

describe("BreakLawNote", () => {
	it("notes a shift past the law's hours with no break, linking to the law in a new tab", () => {
		show({ startTime: "07:00", endTime: "15:00", unpaidBreakMinutes: 0 });

		expect(screen.getByRole("note")).toHaveTextContent(
			"8 hours with no break. Law: a break by 6 hours."
		);
		const link = screen.getByRole("link", {
			name: "Source: the law on breaks",
		});
		expect(link).toHaveAttribute("target", "_blank");
		expect(link).toHaveAttribute("rel", "noopener noreferrer");
	});

	it("counts an overnight shift past midnight", () => {
		show({ startTime: "22:00", endTime: "06:00", unpaidBreakMinutes: 0 });

		expect(screen.getByRole("note")).toHaveTextContent(
			"8 hours with no break."
		);
	});

	it.each([
		[
			"a shift exactly the law's hours",
			{ endTime: "13:00", unpaidBreakMinutes: 0 },
		],
		["a shift with a break", { endTime: "15:00", unpaidBreakMinutes: 30 }],
	])("notes nothing for %s", (_, changes) => {
		show({ startTime: "07:00", ...changes });

		expect(screen.queryByRole("note")).not.toBeInTheDocument();
	});

	it("names the law without a link when the API sends no page", () => {
		show(
			{ startTime: "07:00", endTime: "15:00", unpaidBreakMinutes: 0 },
			{ hours: 6, sourceUrl: null }
		);

		expect(screen.queryByRole("link")).not.toBeInTheDocument();
	});
});
