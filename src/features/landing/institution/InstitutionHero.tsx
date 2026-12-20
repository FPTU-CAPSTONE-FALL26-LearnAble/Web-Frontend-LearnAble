import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, ClipboardCheck, FileText, Monitor } from "lucide-react";
import type { InstitutionLanguage } from "./institutionContent";
import "./institution-hero.css";
import { DesktopHeroScreens } from "./DesktopHeroScreens";

const copy = {
  en: {
    eyebrow: "LEARNABLE / CONNECTED EDUCATION", title: ["One platform.", "Every learner."],
    intro: "Make learning accessible. Bring teaching, practice and assessment together — with your whole university in the picture.",
    request: "Contact our team", explore: "Explore the platform", note: "Built for academic teams. Designed around participation.",
    journey: ["Prepare", "Learn", "Assess", "Review"], scroll: "Discover the connected journey",
  },
  vi: {
    eyebrow: "LEARNABLE / GIÁO DỤC KẾT NỐI", title: ["Một nền tảng.", "Mọi người học."],
    intro: "Mở rộng khả năng tiếp cận học tập. Kết nối giảng dạy, luyện tập và đánh giá trong một hành trình chung của nhà trường.",
    request: "Liên hệ tư vấn", explore: "Khám phá nền tảng", note: "Dành cho đội ngũ học vụ. Để mọi người cùng tham gia.",
    journey: ["Chuẩn bị", "Học tập", "Đánh giá", "Xem xét"], scroll: "Khám phá hành trình kết nối",
  },
};

export function InstitutionHero({ language }: { language: InstitutionLanguage }) {
  const t = copy[language];
  return <section className="bold-hero" aria-labelledby="hero-title">
    <div className="institution-container">
      <div className="bold-hero-topline"><p>{t.eyebrow}</p><span aria-hidden="true">01 — 04</span></div>
      <div className="bold-hero-grid">
        <div className="bold-hero-copy">
          <h1 id="hero-title">{t.title[0]}<span>{t.title[1]}</span></h1>
          <p className="bold-hero-intro">{t.intro}</p>
          <div className="bold-hero-actions"><a href="#contact" className="institution-button institution-button-primary">{t.request}<ArrowUpRight aria-hidden="true" size={19} /></a><a href="#platform" className="bold-hero-explore">{t.explore}<ArrowRight aria-hidden="true" size={18} /></a></div>
          <p className="bold-hero-note">{t.note}</p>
        </div>
        <DesktopHeroScreens language={language} />
      </div>
      <div className="bold-hero-bottom"><ol>{t.journey.map((label,i)=>{const Icon=[FileText,BookOpen,Monitor,ClipboardCheck][i];return <li key={label}><span><Icon size={19} aria-hidden="true" /></span><strong>{label}</strong>{i<3&&<ArrowRight className="bold-journey-arrow" size={16} aria-hidden="true" />}</li>;})}</ol><a href="#challenge">{t.scroll}<ArrowDown size={17} aria-hidden="true" /></a></div>
    </div>
  </section>;
}
