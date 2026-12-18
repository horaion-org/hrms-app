import { createFileRoute } from "@tanstack/react-router";
import { Grades } from "@/pages/Grades";

export const Route = createFileRoute(
	"/_authenticated/_app/organisation/grades"
)({
	component: Grades,
});
