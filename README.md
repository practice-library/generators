# generators
Code generators, one folder and one tag line for each generator type.

| Kind | Tags | Made with |
|---|---|---|
| [`tables`](tables/README.md) | `tables-vMAJOR.MINOR.PATCH` | `@supabase/pg-delta` 1.0.0-alpha.67 |

Needs Node 22.18 or later, and Postgres 17 with its programs on `PATH` or in `/usr/lib/postgresql/17/bin`.

- `npm ci --ignore-scripts && npm run typecheck`
- `npm test`
- `npm run generate` writes the committed sample output again; `npm run generate:check` compares it and fails on any difference.

## Licence

Our own code is under the Apache License 2.0 (`LICENSE`). The tools installed from the package lock files keep their own licences.
