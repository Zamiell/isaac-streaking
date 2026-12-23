interface Category {
  /** Used in URLs and stored in the database, so changing it requires a migration. */
  readonly slug: string;
  readonly name: string;
  readonly goal: string;
  readonly goalDescription: string;
  readonly image: string;
}

export const CATEGORIES = [
  {
    slug: "eden",
    name: "Eden - Chest",
    goal: "Repentance - Chest",
    goalDescription: "Defeat Blue Baby.",
    image: "/characters/eden.png",
  },
  {
    slug: "eden-4-goals",
    name: "Eden - 4 Goals",
    goal: "Repentance - 4 Goals",
    goalDescription:
      "Defeat Blue Baby, The Lamb, Mother, and The Beast, one per run. You can choose the order, but you must repeat it for the entire streak.",
    image: "/characters/eden.png",
  },
  {
    slug: "lost",
    name: "The Lost - Chest",
    goal: "Repentance - Chest",
    goalDescription: "Defeat Blue Baby.",
    image: "/characters/lost.png",
  },
  {
    slug: "tainted-lost",
    name: "Tainted Lost - Chest",
    goal: "Repentance - Chest",
    goalDescription: "Defeat Blue Baby.",
    image: "/characters/tainted-lost.png",
  },
] as const satisfies readonly Category[];

export type CategorySlug = (typeof CATEGORIES)[number]["slug"];

/** For slugs that come from a URL, which might not exist. */
export function findCategory(
  slug: string,
): (typeof CATEGORIES)[number] | undefined {
  return CATEGORIES.find((category) => category.slug === slug);
}

export function getCategory(slug: CategorySlug): Category {
  const category = findCategory(slug);
  if (category === undefined) {
    throw new Error(`Failed to find the category: ${slug}`);
  }

  return category;
}
