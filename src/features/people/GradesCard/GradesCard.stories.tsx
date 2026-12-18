import { QueryClient } from "@tanstack/react-query";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	gradeLadderFixture,
	gradeSummaryOf,
	memberGradeFixture,
} from "@/features/grades/fixtures";
import { storyProviders } from "@/features/organisation/storyApi";
import { GradesCard } from "@/features/people/GradesCard";
import { storyCompany } from "@/features/people/storyCompany";

const COMPANY = "story-company";
const client = new QueryClient({
	defaultOptions: { queries: { retry: false, staleTime: Infinity } },
});
const [so, sso, ss] = gradeLadderFixture();
const PROFILE_KEY = ["people", COMPANY, "profile", "m-1"];
client.setQueryData(["organisation", COMPANY, "grades"], gradeLadderFixture());
client.setQueryData(
	[...PROFILE_KEY, "grades"],
	[
		memberGradeFixture({
			id: "entry-2",
			grade: sso && gradeSummaryOf(sso),
			effectiveFrom: "2026-09-01",
		}),
		memberGradeFixture({
			id: "entry-1",
			grade: so && gradeSummaryOf(so),
			effectiveFrom: "2026-03-01",
		}),
	]
);
client.setQueryData([...PROFILE_KEY, "progression"], {
	heldGrade: sso && gradeSummaryOf(sso),
	heldSince: "2026-09-01",
	nextGrade: ss && gradeSummaryOf(ss),
	eligibleFrom: "2027-09-01",
	coursesStillNeeded: [{ skillId: "s-1", name: "Supervisor course" }],
});

const meta = {
	title: "Features/People/GradesCard",
	component: GradesCard,
	parameters: { layout: "padded", permissions: ["member_profile:read"] },
	args: {
		companyId: COMPANY,
		className: "max-w-xl",
		changeable: false,
		profile: {
			membershipId: "m-1",
			employeeCode: "EMP-10392",
			displayName: "Kent Chua",
			email: "kent.chua@company.com",
			phone: null,
			branchId: "b-1",
			branchName: "Orchard",
			departmentId: "d-1",
			departmentName: "Security",
			jobTitleId: null,
			jobTitleName: null,
			status: "ACTIVE",
			dateOfBirth: null,
			employmentType: null,
			hireDate: null,
			probationEndDate: null,
			endDate: null,
			reportsTo: null,
			invitationPending: false,
		},
	},
	decorators: [storyCompany(client, COMPANY), storyProviders(client)],
} satisfies Meta<typeof GradesCard>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Read-only: the latest grade first, then the next grade and the course still needed. */
export const Default: Story = {};

/** For someone who may change them: "Add grade", and Remove on each row. */
export const Changeable: Story = {
	args: { changeable: true },
};
