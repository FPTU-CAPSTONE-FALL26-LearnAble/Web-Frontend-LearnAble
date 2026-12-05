import { PublicPage } from "@/features/landing/components/PublicPage";
import { challenges } from "@/features/landing/content";
import { landing } from "@/features/landing/redesignContent";

/** The barriers visually impaired students meet, each with what it costs them. */
export function ChallengesRoute() {
  return (
    <PublicPage
      title={challenges.title}
      eyebrow={challenges.eyebrow}
      heading={challenges.heading}
      intro={challenges.intro}
      image={{ src: "/assets/landing/inclusive-campus-v2.webp", alt: landing.campusAlt }}
      next={{ to: "/solution", title: challenges.nextTitle }}
    >
      <ol className="grid gap-6 lg:grid-cols-2">
        {challenges.items.map((item) => (
          <li key={item.title} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-6 text-card-foreground">
            <h2 className="text-2xl font-semibold tracking-tight">{item.title}</h2>
            <dl className="flex flex-col gap-4 text-lg leading-relaxed">
              <div>
                <dt className="font-semibold ">{challenges.whatLabel}</dt>
                <dd>{item.what}</dd>
              </div>
              <div className="border-t-2 border-border pt-4">
                <dt className="font-semibold ">{challenges.effectLabel}</dt>
                <dd>{item.effect}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ol>
    </PublicPage>
  );
}
