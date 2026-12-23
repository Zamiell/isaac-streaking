import type { CategorySlug } from "@/lib/categories";
import { CATEGORIES } from "@/lib/categories";
import Image from "next/image";
import Link from "next/link";

interface Props {
  readonly current: CategorySlug;
}

export function CategoryTabs({ current }: Props) {
  return (
    <nav
      aria-label="Leaderboards"
      className="mb-6 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4"
    >
      {CATEGORIES.map(({ slug, name, image }) => {
        const isCurrent = slug === current;

        return (
          <Link
            aria-current={isCurrent ? "page" : undefined}
            className={`text-ink hover:border-ink flex flex-col items-center justify-end gap-2 border-b-6 px-2 py-3 text-center no-underline sm:text-xl ${
              isCurrent ? "border-blood" : "border-transparent"
            }`}
            href={`/leaderboards/${slug}`}
            key={slug}
          >
            <Image
              alt=""
              className="h-auto w-14 [image-rendering:pixelated]"
              height={66}
              src={image}
              unoptimized
              width={56}
            />
            {name}
          </Link>
        );
      })}
    </nav>
  );
}
