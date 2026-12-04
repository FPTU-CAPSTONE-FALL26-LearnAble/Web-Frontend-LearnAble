import {
  ArrowRight,
  Check,
  BookOpen,
  Headphones,
  ClipboardCheck,
} from "lucide-react";
import { Link } from "react-router";
import { PublicPage } from "@/features/landing/components/PublicPage";
import { cta, sectionTitle } from "@/features/landing/components/publicStyles";
import { home, howItWorks } from "@/features/landing/content";
import { landing as t } from "@/features/landing/redesignContent";
import { cn } from "@/shared/ui/cn";
const benefitIcons = [Headphones, BookOpen, ClipboardCheck];
export function LandingRoute() {
  return (
    <PublicPage
      title={home.title}
      eyebrow={home.eyebrow}
      heading={t.heading}
      intro={t.intro}
      image={{
        src: "/assets/landing/university-classmates-v3.webp",
        alt: t.imageAlt,
      }}
      actions={
        <>
          <Link to="/register-university" className={cn(cta.base, cta.primary)}>
            {t.partner}
            <ArrowRight aria-hidden className="size-5 shrink-0" />
          </Link>
          <Link to="/student/login" className={cn(cta.base, cta.secondary)}>
            {t.student}
            <ArrowRight aria-hidden className="size-5 shrink-0" />
          </Link>
        </>
      }
    >
      <section aria-labelledby="benefits-title">
        <div className="public-section-intro">
          <h2 id="benefits-title" className={sectionTitle}>
            {t.benefitsTitle}
          </h2>
          <p>{t.benefitsIntro}</p>
        </div>
        <ul className="public-benefit-list">
          {t.benefits.map((item, index) => {
            const Icon = benefitIcons[index];
            return (
              <li key={item.title}>
                <Icon aria-hidden className="size-7" />
                <h3 className="text-2xl font-semibold">{item.title}</h3>
                <p>{item.body}</p>
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-labelledby="learner-title" className="public-story">
        <img
          src="/assets/landing/lecturer-support-v2.webp"
          alt={t.lecturerAlt}
          width={1200}
          height={800}
          loading="lazy"
        />
        <div className="public-story-copy">
          <h2 id="learner-title" className={sectionTitle}>
            {t.learnerTitle}
          </h2>
          <p>{t.learnerBody}</p>
          <ul className="space-y-4">
            {t.learnerPoints.map((point) => (
              <li key={point} className="flex items-start gap-3">
                <Check aria-hidden className="mt-1 size-5 shrink-0" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
          <Link to="/accessibility" className="public-text-link">
            {t.learnerLink}
            <ArrowRight aria-hidden className="size-5" />
          </Link>
        </div>
      </section>
      <section aria-labelledby="journey-title" className="public-journey">
        <div className="public-section-intro">
          <h2 id="journey-title" className={sectionTitle}>
            {t.journeyTitle}
          </h2>
          <p>{t.journeyIntro}</p>
        </div>
        <ol className="public-steps">
          {howItWorks.flow.map((step, index) => (
            <li key={step.title}>
              <span className="public-step-number" aria-hidden>
                {index + 1}
              </span>
              <h3 className="text-2xl font-semibold">{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
        <Link to="/how-it-works" className="public-text-link">
          {t.journeyLink}
          <ArrowRight aria-hidden className="size-5" />
        </Link>
      </section>
      <section aria-labelledby="explore-title" className="public-explore">
        <div className="public-section-intro">
          <h2 id="explore-title" className={sectionTitle}>
            {t.exploreTitle}
          </h2>
          <p>{t.exploreIntro}</p>
        </div>
        <ul className="public-explore-links">
          {home.explore.map((page) => (
            <li key={page.to}>
              <Link to={page.to}>
                <span>
                  <strong className="text-2xl font-semibold">
                    {page.title}
                  </strong>
                  <span>{page.body}</span>
                </span>
                <ArrowRight aria-hidden className="size-6 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section
        aria-labelledby="universities-title"
        className="public-invitation"
      >
        <div>
          <h2 id="universities-title" className={sectionTitle}>
            {t.invitationTitle}
          </h2>
          <p>{t.invitationBody}</p>
          <Link to="/register-university" className={cn(cta.base, cta.primary)}>
            {t.invitationLink}
            <ArrowRight aria-hidden className="size-5 shrink-0" />
          </Link>
        </div>
        <img
          src="/assets/landing/inclusive-campus-v2.webp"
          alt={t.campusAlt}
          width={1200}
          height={800}
          loading="lazy"
        />
      </section>
    </PublicPage>
  );
}
