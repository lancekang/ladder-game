import { PageIntro } from "@/components/page-intro";
import { PassGame } from "@/components/games/loaders";
import { contentBySlug } from "@/lib/content";

const item = contentBySlug("croc");
export const metadata = { title: item.title, description: item.summary };

export default function Page() {
  return (
    <>
      <PageIntro slug="croc" />
      <PassGame game="croc" />
    </>
  );
}
