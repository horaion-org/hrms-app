import {
	useMutation,
	useQuery,
	useQueryClient,
	type UseMutationResult,
	type UseQueryResult,
} from "@tanstack/react-query";
import type { IsoDate } from "@/components/forms/Calendar";
import {
	addMemberGrade,
	fetchMemberGrades,
	removeMemberGrade,
	type MemberGrade,
} from "@/features/grades/api";
import { administrativeMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";

/** Where a person's profile reads are kept; their grades and next grade sit under it. */
const profileKey = (
	companyId: string,
	membershipId: string
): readonly ["people", string, "profile", string] =>
	["people", companyId, "profile", membershipId] as const;

/** A person's grades, newest first. */
export const useMemberGrades = (
	companyId: string,
	membershipId: string
): UseQueryResult<Array<MemberGrade>> =>
	useQuery({
		queryKey: [...profileKey(companyId, membershipId), "grades"],
		queryFn: ({ signal }) => fetchMemberGrades(companyId, membershipId, signal),
		meta: administrativeMeta(companyId),
		retry,
	});

/**
 * A change to a person's grades. It refreshes everything read for their
 * profile, because their next grade follows the grade they hold.
 */
const useMemberGradeChange = <TVariables, TResult>(
	companyId: string,
	membershipId: string,
	change: (variables: TVariables) => Promise<TResult>,
	successMessage: "people.grades.toast.added" | "people.grades.toast.removed"
): UseMutationResult<TResult, Error, TVariables> => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: change,
		meta: { successMessage },
		onSuccess: () =>
			client.invalidateQueries({
				queryKey: profileKey(companyId, membershipId),
			}),
	});
};

/** Records that the person holds a grade from a day. */
export const useAddMemberGrade = (
	companyId: string,
	membershipId: string
): UseMutationResult<
	MemberGrade,
	Error,
	{ gradeId: string; effectiveFrom: IsoDate }
> =>
	useMemberGradeChange(
		companyId,
		membershipId,
		(body: { gradeId: string; effectiveFrom: IsoDate }) =>
			addMemberGrade(companyId, membershipId, body),
		"people.grades.toast.added"
	);

/** Removes one entry of the person's grades. */
export const useRemoveMemberGrade = (
	companyId: string,
	membershipId: string
): UseMutationResult<void, Error, string> =>
	useMemberGradeChange(
		companyId,
		membershipId,
		(entryId: string) => removeMemberGrade(companyId, membershipId, entryId),
		"people.grades.toast.removed"
	);
