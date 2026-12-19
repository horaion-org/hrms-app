import { createFileRoute } from "@tanstack/react-router";
import { SitesAndPosts } from "@/pages/SitesAndPosts";

/** The chosen site, kept in the URL so the page reopens on it. */
export type SitesSearch = { site?: string };

export const Route = createFileRoute("/_authenticated/_app/organisation/sites")(
	{
		validateSearch: (search: Record<string, unknown>): SitesSearch => ({
			site: typeof search["site"] === "string" ? search["site"] : undefined,
		}),
		component: SitesAndPosts,
	}
);
