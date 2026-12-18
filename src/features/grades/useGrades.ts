import {
	skipToken,
	useMutation,
	useQuery,
	useQueryClient,
	type UseMutationResult,
	type UseQueryResult,
} from "@tanstack/react-query";
import {
	createGrade,
	fetchGrades,
	reorderGrades,
	updateGrade,
	type Grade,
	type GradeBody,
	type UpdateGradeBody,
} from "@/features/grades/api";
import { administrativeMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";
import { useAccess } from "@/features/workspace/useAccess";

/** The company's grade ladder, lowest rank first; read by anyone holding `member_profile:read` somewhere. */
export const useGrades = (companyId: string): UseQueryResult<Array<Grade>> => {
	const allowed = useAccess().canAnywhere("member_profile:read");
	return useQuery({
		queryKey: ["organisation", companyId, "grades"],
		queryFn: allowed
			? ({ signal }): Promise<Array<Grade>> => fetchGrades(companyId, signal)
			: skipToken,
		meta: administrativeMeta(companyId),
		retry,
	});
};

/**
 * A change to the ladder. It refreshes the company's lists and the people's
 * grades too, because a grade is shown on job titles, skills and profiles.
 */
const useLadderChange = <TVariables, TResult>(
	companyId: string,
	change: (variables: TVariables) => Promise<TResult>,
	successMessage:
		| "organisation.grades.toast.created"
		| "organisation.grades.toast.updated"
		| "organisation.grades.toast.reordered"
): UseMutationResult<TResult, Error, TVariables> => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: change,
		meta: { successMessage },
		// Reloaded in the background, refused or not: a refused reorder means the ladder changed meanwhile.
		onSettled: () => {
			void client.invalidateQueries({ queryKey: ["organisation", companyId] });
			void client.invalidateQueries({ queryKey: ["people", companyId] });
		},
	});
};

/** Adds an active grade at the top of the ladder. */
export const useCreateGrade = (
	companyId: string
): UseMutationResult<Grade, Error, GradeBody> =>
	useLadderChange(
		companyId,
		(body: GradeBody) => createGrade(companyId, body),
		"organisation.grades.toast.created"
	);

/** Replaces a grade's fields and status. */
export const useUpdateGrade = (
	companyId: string
): UseMutationResult<
	Grade,
	Error,
	{ gradeId: string; body: UpdateGradeBody }
> =>
	useLadderChange(
		companyId,
		({ gradeId, body }: { gradeId: string; body: UpdateGradeBody }) =>
			updateGrade(companyId, gradeId, body),
		"organisation.grades.toast.updated"
	);

/** Sets the ladder's order from every grade's id, lowest first. */
export const useReorderGrades = (
	companyId: string
): UseMutationResult<Array<Grade>, Error, ReadonlyArray<string>> =>
	useLadderChange(
		companyId,
		(gradeIds: ReadonlyArray<string>) => reorderGrades(companyId, gradeIds),
		"organisation.grades.toast.reordered"
	);
