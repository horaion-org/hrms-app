import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { fetchProgression, type Progression } from "@/features/skills/api";
import { administrativeMeta } from "@/features/workspace/queryAccess";
import { retry } from "@/features/workspace/retry";

/** A person's next grade and the courses they still need; `null` when there is nothing to project. */
export const useProgression = (
	companyId: string,
	membershipId: string
): UseQueryResult<Progression | null> =>
	useQuery({
		// Under the person's profile key, so a change to their grades reads it again.
		queryKey: ["people", companyId, "profile", membershipId, "progression"],
		queryFn: ({ signal }) => fetchProgression(companyId, membershipId, signal),
		meta: administrativeMeta(companyId),
		retry,
	});
