import Image from "next/image";
import Link from "next/link";
import type { GuidePhoto } from "@/lib/traffic/photos";

/** A product photo inside a guide. Shown whole, never cropped. */
export default function GuideFigure({ photo, priority = false }: { photo: GuidePhoto; priority?: boolean }) {
  return (
    <figure className="flex flex-col gap-3">
      <Link
        href={photo.href}
        className="relative block aspect-square bg-[#270b1b] border border-[rgba(196,163,115,0.15)] rounded-[6px] overflow-hidden"
      >
        <Image
          src={photo.src}
          alt={photo.alt}
          fill
          priority={priority}
          className="object-contain"
          sizes="(max-width: 720px) 100vw, 672px"
        />
      </Link>
      <figcaption className="font-body font-light italic text-center text-sm text-[rgba(245,237,224,0.55)]">
        {photo.caption}
      </figcaption>
    </figure>
  );
}
