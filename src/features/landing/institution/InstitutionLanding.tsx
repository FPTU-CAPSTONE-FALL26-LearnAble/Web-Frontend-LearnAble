import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, ArrowUpRight, BookOpen, Building2, Check, CheckCircle2, ClipboardCheck, FileText, GraduationCap, Menu, Monitor, Users, X } from "lucide-react";
import { useLocaleStore } from "@/lib/i18n/localeStore";
import { institutionContent } from "./institutionContent";
import { InstitutionDemo } from "./InstitutionDemo";
import { InstitutionHero } from "./InstitutionHero";
import { InstitutionContact } from "./InstitutionContact";
import "./institution-landing.css";

const anchors = ["challenge", "platform", "student-experience", "implementation"];
const stageIcons = [FileText, BookOpen, Monitor, ClipboardCheck];

export function InstitutionLanding() {
  const language = useLocaleStore(state => state.locale);
  const setLanguage = useLocaleStore(state => state.setLocale);
  const t = institutionContent[language];
  const [menu, setMenu] = useState(false);
  const [stage, setStage] = useState(0);
  const menuButton = useRef<HTMLButtonElement>(null);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  useEffect(() => { document.title = t.title; }, [t.title]);
  useEffect(() => {
    if (!menu) return;
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setMenu(false); menuButton.current?.focus(); } };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [menu]);
  return <div className="institution-site" lang={language}>
    <a className="institution-skip" href="#main">{t.skip}</a>
    <header className="institution-header">
      <div className="institution-container institution-header-inner">
        <Link to="/" aria-label="LearnAble" className="institution-brand"><img src="/assets/brand/learnable-logo.png" width={136} height={52} alt="LearnAble" /></Link>
        <nav id="institution-navigation" aria-label={language === "en" ? "Main navigation" : "Điều hướng chính"} data-open={menu}>
          {t.nav.map((label, index) => <a key={anchors[index]} href={`#${anchors[index]}`} onClick={() => setMenu(false)}>{label}</a>)}
        </nav>
        <div className="institution-header-actions">
          <div className="institution-languages" role="group" aria-label={t.language}>
            <button type="button" lang="en" aria-pressed={language === "en"} aria-label="English" onClick={() => setLanguage("en")}>EN</button><span aria-hidden>/</span><button type="button" lang="vi" aria-pressed={language === "vi"} aria-label="Tiếng Việt" onClick={() => setLanguage("vi")}>VI</button>
          </div>
          <Link className="institution-signin" to="/login">{t.signIn}</Link>
          <a className="institution-button institution-button-primary institution-header-cta" href="#contact">{t.request}<ArrowUpRight aria-hidden size={16} /></a>
          <button ref={menuButton} className="institution-menu" type="button" aria-controls="institution-navigation" aria-expanded={menu} aria-label={menu ? t.close : t.menu} onClick={() => setMenu(!menu)}>{menu ? <X aria-hidden /> : <Menu aria-hidden />}</button>
        </div>
      </div>
    </header>
    <main id="main">
      <InstitutionHero language={language} />
      <section className="institution-role-strip institution-container" aria-label={t.rolesIntro}><p>{t.rolesIntro}</p><ul>{t.roles.map((role, index) => { const Icon = [Building2, GraduationCap, ClipboardCheck, Users][index]; return <li key={role}><Icon aria-hidden size={21} />{role}</li>; })}</ul></section>
      <section id="challenge" className="institution-chapter institution-container"><div className="institution-section-heading"><p className="institution-eyebrow">{t.challengeLabel}</p><h2>{t.challengeTitle}</h2><p>{t.challengeIntro}</p></div><div className="institution-problems">{t.challenges.map((item, index) => <article key={item.title}><span className="institution-index">0{index + 1}</span><h3>{item.title}</h3><p>{item.body}</p></article>)}</div></section>
      <section id="platform" className="institution-platform"><div className="institution-container"><div className="institution-section-heading"><p className="institution-eyebrow">{t.workflowLabel}</p><h2>{t.workflowTitle}</h2><p>{t.workflowIntro}</p></div>
        <div className="institution-workflow-tabs" role="tablist" tabIndex={-1} aria-label={language === "en" ? "Academic workflow" : "Quy trình học vụ"} onKeyDown={event => { let next = stage; if (event.key === "ArrowRight") next = (stage + 1) % 4; else if (event.key === "ArrowLeft") next = (stage + 3) % 4; else if (event.key === "Home") next = 0; else if (event.key === "End") next = 3; else return; event.preventDefault(); setStage(next); tabs.current[next]?.focus(); }}>{t.workflowTabs.map((label, index) => <button ref={node => { tabs.current[index] = node; }} id={`workflow-tab-${index}`} aria-controls={`workflow-panel-${index}`} key={label} role="tab" type="button" aria-selected={stage === index} tabIndex={stage === index ? 0 : -1} onClick={() => setStage(index)}><span>0{index + 1}</span>{label}</button>)}</div>
        {t.workflow.map((active, panel) => <div key={panel} hidden={stage !== panel} className="institution-workflow-panel" id={`workflow-panel-${panel}`} aria-labelledby={`workflow-tab-${panel}`} role="tabpanel" tabIndex={0}><div className="institution-workflow-copy"><h3>{active.title}</h3><p>{active.body}</p><ul>{active.points.map(point => <li key={point}><Check aria-hidden size={18} />{point}</li>)}</ul><a href="#student-experience" className="institution-text-link">{t.nav[2]}<ArrowRight aria-hidden size={17} /></a></div><div className="institution-product-preview"><div className="institution-preview-top"><span><span /><span /><span /></span><span>{t.sample}</span></div><div className="institution-preview-body"><p className="institution-eyebrow">{active.surface}</p><h4>{active.screen}</h4>{active.rows.map((row, index) => { const Icon = stageIcons[index]; return <div className="institution-preview-row" key={row}><div><Icon aria-hidden size={20} /><strong>{row}</strong></div><span><CheckCircle2 aria-hidden size={14} />{active.states[index]}</span></div>; })}<p className="institution-small">{t.sampleNote}</p></div></div></div>)}
      </div></section>
      <section id="student-experience" className="institution-chapter institution-container institution-experience"><div className="institution-section-heading"><p className="institution-eyebrow">{t.experienceLabel}</p><h2>{t.experienceTitle}</h2><p>{t.experienceIntro}</p><ul>{t.experiencePoints.map(point => <li key={point}><CheckCircle2 aria-hidden size={18} />{point}</li>)}</ul><p className="institution-small">{t.experienceNote}</p></div><InstitutionDemo key={language} language={language} /></section>
      <section className="institution-value"><div className="institution-container"><div className="institution-section-heading"><p className="institution-eyebrow">{t.valueLabel}</p><h2>{t.valueTitle}</h2></div><div className="institution-benefits">{t.benefits.map((item, index) => { const Icon = [Building2, BookOpen, ClipboardCheck, Users][index]; return <article key={item.role}><Icon aria-hidden size={26} /><p className="institution-small">{item.role}</p><h3>{item.title}</h3><p>{item.body}</p></article>; })}</div></div></section>
      <section id="implementation" className="institution-chapter institution-container"><div className="institution-section-heading"><p className="institution-eyebrow">{t.implementationLabel}</p><h2>{t.implementationTitle}</h2><p>{t.implementationIntro}</p></div><ol className="institution-rollout">{t.rollout.map((item, index) => <li key={item.title}><span>0{index + 1}</span><div><h3>{item.title}</h3><p>{item.body}</p></div></li>)}</ol><div className="institution-faq"><h3>{t.faqTitle}</h3><div>{t.faqs.map(item => <details key={item.q}><summary>{item.q}<span aria-hidden>+</span></summary><p>{item.a}</p></details>)}</div></div></section>
      <section id="contact" className="institution-contact"><div className="institution-container institution-contact-grid"><div className="institution-section-heading"><p className="institution-eyebrow">{t.contactLabel}</p><h2>{t.contactTitle}</h2><p>{t.contactIntro}</p><ol>{t.contactSteps.map(step => <li key={step}><CheckCircle2 aria-hidden size={18} />{step}</li>)}</ol><p className="institution-small">{t.contactNote}</p></div><InstitutionContact key={language} language={language} /></div></section>
    </main>
    <footer className="institution-footer institution-container"><div><Link to="/" className="institution-brand" aria-label="LearnAble"><img src="/assets/brand/learnable-logo.png" width={136} height={52} alt="LearnAble" loading="lazy" /></Link><p>{t.footer}</p></div><nav aria-label={language === "en" ? "Useful links" : "Liên kết hữu ích"}>{["/accessibility", "/download", "/register-university", "/student/login"].map((href, index) => <Link key={href} to={href}>{t.footerLinks[index]}<ArrowUpRight aria-hidden size={15} /></Link>)}</nav><p className="institution-footer-bottom">{t.copyright}</p></footer>
  </div>;
}
