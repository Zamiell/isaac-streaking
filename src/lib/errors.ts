const POSTGRES_UNIQUE_VIOLATION = "23505";

/** Drizzle wraps the error from the database driver, so we also have to check the cause. */
export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Error
    && (("code" in error && error.code === POSTGRES_UNIQUE_VIOLATION)
      || isUniqueViolation(error.cause))
  );
}
