import { contentBySlug } from "@/lib/content";

/** Title block shown above each content page, driven by the content registry. */
export function PageIntro({ slug }: { slug: string }) {
  const item = contentBySlug(slug);
  return (
    <div className="mb-5">
      <h1 className="text-[clamp(24px,3vw,34px)] font-black tracking-[-1.5px]">
        {item.emoji} {item.title}
      </h1>
      <p className="mt-1 text-sm text-[#81798a]">{item.summary}</p>
    </div>
  );
}
