// This is the configuration file for ESLint, the TypeScript linter:
// https://eslint.org/docs/latest/use/configure/

// @ts-check

import { completeConfigBase } from "eslint-config-complete";
// @template-ignore-next-line
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig(
  // https://github.com/complete-ts/complete/blob/main/packages/eslint-config-complete/src/base.js
  ...completeConfigBase,

  {
    rules: {
      // Insert changed or disabled rules here, if necessary.
      // @template-customization-start

      // The types of queries and sessions are inferred from the schema.
      "@typescript-eslint/explicit-module-boundary-types": "off",
      "complete/no-mutable-return": "off",

      // Next.js resolves imports without file extensions.
      "n/file-extension-in-import": "off",

      // Drizzle queries are made of nested calls.
      "unicorn/max-nested-calls": "off",

      // React, Drizzle, and PostgreSQL all use null.
      "unicorn/no-null": "off",

      // Transactions and queries are awaited inside of try blocks.
      "unicorn/try-complexity": "off",

      // @template-customization-end
    },
  },

  // @template-customization-start

  globalIgnores([".next/", ".pglite/", "drizzle/", "next-env.d.ts"]),

  {
    files: ["src/app/**"],
    rules: {
      // Next.js requires default exports for pages and unassigned imports for CSS.
      "import-x/no-default-export": "off",
      "import-x/no-unassigned-import": "off",
    },
  },
  {
    files: ["**/*.tsx"],
    rules: {
      // The "ReactNode" type is not immutable.
      "complete/type-declaration-immutability": "off",
    },
  },
  {
    files: ["src/db/schema.ts"],
    rules: {
      // This is the order of the columns in the database.
      "complete/sort-objects": "off",
    },
  },

  // @template-customization-end
);
