interface Category {
  /** Used in URLs and stored in the database, so it must never change. */
  readonly slug: string;
  readonly character: string;
  readonly goal: string;
  readonly goalDescription: string;
  readonly image: string;
}

export const CATEGORIES = [
  {
    slug: "eden",
    character: "Eden",
    goal: "Repentance - Chest",
    goalDescription: "Defeat Blue Baby.",
    image: "/characters/eden.png",
  },
  {
    slug: "lost",
    character: "Tainted Lost",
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
