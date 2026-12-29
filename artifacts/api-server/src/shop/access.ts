/**
 * THE ONE SWITCH for what the plan opens (project head, 26 Dec 2026: "While testing irrespective of whether they select
 * a plan or not, they still get access to the whole website"). On while open testing is on: "Not now", no plan and an
 * ended plan all keep the whole app open.
 *
 * What is closed without a plan has NOT been decided (it is on the 'Before launch' list), so today this only changes
 * what the plan pages say; no page or route is locked anywhere. When it is decided, that lock must ask this first.
 */
// This fork has no open testing (CLAUDE.md, fork difference 1), so this is upstream's "open testing off" value.
export const everythingOpen = () => false;
