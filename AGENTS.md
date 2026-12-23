# `isaac-streaking` Agent Instructions

- Once your changes pass all checks (`bun run lint` and `bun run test`), commit
  and push them automatically, without asking first.
- After pushing a commit, always give the user a link to that commit on GitHub.
- Pushing to `main` runs new migrations on the production database. If a
  migration deletes or overwrites data, ask the user before pushing it.
- Migrations must be compatible with the version of the site that is already
  deployed, since it keeps running for a short time afterwards.
