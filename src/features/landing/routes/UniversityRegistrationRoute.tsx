import { PublicPage } from "@/features/landing/components/PublicPage";
import { UniversityRequestSection } from "@/features/landing/components/UniversityRequestSection";
import { universityRequest } from "@/features/landing/universityRequestContent";

/** FR-62 on its own page in the public menu: a university asks to use LearnAble. */
export function UniversityRegistrationRoute() {
  const { page } = universityRequest;
  return (
    <PublicPage
      title={page.title}
      eyebrow={page.eyebrow}
      heading={page.heading}
      intro={page.intro}
    >
      <UniversityRequestSection titled={false} />
    </PublicPage>
  );
}
