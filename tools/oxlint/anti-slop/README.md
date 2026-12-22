# anti-slop rules (copied)

These are 3 of the 18 general rules from `dmmulroy/anti-slop` by Dillon Mulroy, MIT license (see `LICENSE`). They were copied on 2026-11-23 from commit `63dbb09`. The project owns this copy: change it here, and never fetch over it.

| Rule | What it stops |
|---|---|
| `require-safety-comment-for-type-assertion` | A type cast (`x as Foo`) with no `SAFETY:` comment saying why it is safe. |
| `no-chained-type-assertions` | A double cast such as `x as unknown as Foo`, which throws away type checking. |
| `no-object-parameters` | A function input typed as the vague `object` type. |

The other 15 rules were left out. On Helix they flagged mostly style or false alarms (`~/Documents/Setup/docs/explain/2026-11-23-12-rules/lint-review.md`).

Only the `rules/` and `shared/` files that these 3 rules import are here. `rules/*.ts`, `shared/*.ts` and `LICENSE` are byte-identical to upstream at `63dbb09`; `index.ts` (3 of the 18 rules) and `package.json` (marks the folder as ES modules) are local. Record any later edit to a copied file in this README. Oxlint does not lint this folder, so two upstream `as unknown as` casts in `shared/` stay as they are. Upstream now points users to `cloudflare/oxlint-config`, so this copy is maintained here. Oxlint and `@oxlint/plugins` must stay at the same exact version in `package.json`. `.oxlintrc.json` turns the plugin on, and `../anti-slop.test.ts` proves each rule still fires, using cases from the upstream tests, and that the overrides exempt only test files.
