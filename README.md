# isaac-streaking

<!-- markdownlint-disable MD033 -->

This is the source code for the [Isaac Streaking Leaderboards](https://www.isaacstreaking.com/), a website that tracks streaking records for _[The Binding of Isaac: Repentance](https://store.steampowered.com/app/1426300/The_Binding_of_Isaac_Repentance/)_.

The website is built with [Next.js](https://nextjs.org/), [Drizzle](https://orm.drizzle.team/), [Better Auth](https://www.better-auth.com/), and [Tailwind CSS](https://tailwindcss.com/). It is hosted by [Vercel](https://vercel.com/) + [Supabase](https://supabase.com/).

Join our [Discord server](https://discord.gg/GwhUeQjHTF).

<br>

## Dev

Clone the repo:

```bash
git clone git@github.com:Zamiell/isaac-streaking.git
cd isaac-streaking
```

Install dependencies:

```bash
corepack enable
yarn install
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

Start a local database (stored in the ".pglite" directory, so you do not need to install PostgreSQL) and leave it running:

```bash
yarn db:local
```

In another terminal, create the tables and run the server for development:

```bash
yarn db:migrate
yarn dev
```

Before committing, run the checks:

```bash
yarn check
yarn lint
yarn test
```

After changing "src/db/schema.ts", run `yarn db:generate` to create a migration.

<br>

## Production

- Pushing to the `main` branch deploys the site to Vercel. Set the variables from ".env.example" in the Vercel project.
- Migrations are not run automatically. Run `yarn db:migrate` with `DATABASE_URL` set to the production database.
- To make someone a moderator (or ban them), edit their row in the `user` table:

```sql
UPDATE "user" SET "isModerator" = true WHERE "username" = 'Alice';
UPDATE "user" SET "isBanned" = true WHERE "username" = 'Bob';
```
