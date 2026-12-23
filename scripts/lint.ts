import { $, DEFAULT_LINT_COMMANDS, lintCommands } from "complete-node";

const TEMPLATE_CHECK_COMMAND = "complete-cli check";

// Generate the types for the routes, which are needed for type-checking.
await $`next typegen`;

await lintCommands(import.meta.dirname, [
  ...DEFAULT_LINT_COMMANDS.filter(
    (command) => command !== TEMPLATE_CHECK_COMMAND,
  ),

  // - "build.ts" - The project is built with Next.js.
  // - "LICENSE" - The project uses the GPL instead of the MIT license.
  // - "lint.ts" - This file is customized.
  `${TEMPLATE_CHECK_COMMAND} --ignore build.ts,LICENSE,lint.ts`,
]);
