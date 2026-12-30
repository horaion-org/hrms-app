# src/common

The common directory (also called lib) contains files common to the entire application.

The directory contains:

- `types.ts`: the `FunctionComponent` return type, and the `Heroicon` type that also describes Horaion's own icons.
- `createMemoryRouter.tsx`: the memory router used by tests and stories (below).
- `joinClassNames.ts`: joins the class names that are set, for components that accept a `className`.
- `companyPath.ts`: `/api/v1/companies/{companyId}`, the path every company-scoped request starts from, and
  `departmentPath` for one Branch's Department under it.
- `countries.ts`: the ISO 3166-1 alpha-2 codes the API accepts and their names in the user's language.
- `relativeTime.ts`: `timeAgo`, the localised "5 minutes ago" used by activity and notifications.
- `useNow.ts`: the current time, renewed on an interval, for relative times that must stay current while shown.
- `useMovedArrowFocus.ts`: keeps a keyboard user on the moved item's arrow in a list reordered with up and down
  arrows.
- `importRefusal.ts`: the file checks and refusal-code fallback that the people and organisation imports share.
- `formattingLocale.ts`, `dateTimeFormatIn.ts`: the locale dates are written in, and a date format in an IANA time zone.
- `refusal.ts`: `mapRefusal` (a refused request to frontend-owned field and form copy) and `refusalCodeOf` (the
  `"<status> <errorCode>"` key refusal tables are keyed by).
- `schemas.ts`: API shapes several features read: `memberRefSchema`, `formerMemberRefSchema` (name null once the
  member left), `pagedSchema(item)` and the app's `ListPage`; `api-client.ts`'s `fetchList` reads a paged list into it.
- `formatDay.ts`: `formatDay`, an ISO date as "Mon, 12 Oct" in the person's language, for scheduling, the dashboard,
  notifications and shift preferences.
- `weeks.ts`: Monday-first weeks as ISO dates (`mondayOf`, `weeksOf`, `daysOf`), shared by scheduling and availability.
- `isoDate.ts`: `ISO_DATE_FORMAT`, the dayjs format of an ISO day ("YYYY-MM-DD"); the one home of that format.

## Memory router (tests and stories)

`MemoryRouterHarness` from `@/components/utils/MemoryRouterHarness` renders its
children inside a real TanStack Router with memory history. Pass `initialEntry`
(defaults to `/`). Changing the initial entry resets the router to that location.
New children, such as changed Storybook args, re-render in place and keep the
current location. In stories, add the `withMemoryRouter` decorator and set an
`initialEntry` parameter instead of wrapping the story by hand.

The isolated route tree supports `/` and `/register` without loading app screens.
Module stories use `/` for Dashboard with `activeOptions={{ exact: true }}` and
`/register` as a stand-in destination for the other Modules, distinguished with
`search={{ module: "scheduling" }}` (and `"leave"`, `"people"`, `"organisation"`).
For example, use `/register?module=people` as the initial entry. These are isolated
component examples, not the application's module navigation.

For tests that inspect the location, or server/static rendering, use
`createMemoryRouter(children, initialEntry)` from `@/common/createMemoryRouter`.
Await `router.load()`, then render `RouterProvider` with that router. The factory
is browser-independent and has no Testing Library or Storybook dependencies.
