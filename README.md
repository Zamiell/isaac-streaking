# isaac-streaking

<!-- markdownlint-disable MD033 -->

This is the source code for the
[Isaac Streaking Leaderboards](https://www.isaacstreaking.com/), a website that
tracks streaking records for
_[The Binding of Isaac: Repentance](https://store.steampowered.com/app/1426300/The_Binding_of_Isaac_Repentance/)_.

The website is built with [Next.js](https://nextjs.org/),
[Drizzle](https://orm.drizzle.team/),
[Better Auth](https://www.better-auth.com/), and
[Tailwind CSS](https://tailwindcss.com/). It is hosted by
[Vercel](https://vercel.com/) + [Neon](https://neon.com/).

Join our [Discord server](https://discord.gg/GwhUeQjHTF).

<br>

## Dev

Clone the repo:

```bash
git clone git@github.com:Zamiell/isaac-streaking.git
cd isaac-streaking
```

Install dependencies (which requires [Node.js](https://nodejs.org/) and
[Bun](https://bun.sh/)):

```bash
bun install
```

Open the project in [VSCode](https://code.visualstudio.com/):

```bash
code .
```

Set up environment variables:

```bash
cp .env.example .env
code .env # Fill in the values accordingly.
```

Start a local database (stored in the ".pglite" directory, so you do not need to
install PostgreSQL) and leave it running:

```bash
bun run db:local
```

In another terminal, create the tables and run the server for development:

```bash
bun run db:migrate
bun run dev
```

Before committing, run the checks:

```bash
bun run lint
bun run test
```

After changing "src/db/schema.ts", run `bun run db:generate` to create a
migration.

<br>

## Production

- Pushing to the `main` branch deploys the site to Vercel. Set the variables
  from ".env.example" in the Vercel project.
- Migrations are not run automatically. Run `bun run db:migrate` with
  `DATABASE_URL` set to the direct (not pooled) connection string from Neon.
- To make someone a moderator (or ban them), edit their row in the `user` table:

```sql
UPDATE "user" SET "isModerator" = true WHERE "username" = 'Alice';
UPDATE "user" SET "isBanned" = true WHERE "username" = 'Bob';
```

- The streaks from the old spreadsheet are in the `imported_streak` table. If
  one of those players makes an account, link their streaks to it so that they
  are not listed twice:

```sql
UPDATE "imported_streak"
SET "userId" = (SELECT "id" FROM "user" WHERE "username" = 'Alice')
WHERE "profileUrl" = 'https://www.twitch.tv/alice';
```
