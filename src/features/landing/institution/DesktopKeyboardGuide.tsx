import { Keyboard, X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/shared/ui/primitives/dialog";
import type { InstitutionLanguage } from "./institutionContent";
import { desktopShortcutGroups } from "./desktopShortcutGuide";

const copy = {
  en: { open: "Main keyboard controls", title: "Desktop keyboard controls", intro: "The main shortcuts for listening, answering, moving between questions and submitting. Personalised bindings may differ; check the desktop app for your active controls.", close: "Close keyboard guide", region: "Main keyboard shortcut list", note: "This guide describes the desktop exam. These shortcuts do not perform exam actions on the landing page." },
  vi: { open: "Phím điều khiển chính", title: "Phím điều khiển desktop", intro: "Các phím chính để nghe, chọn đáp án, chuyển câu và nộp bài. Thiết lập cá nhân có thể khác; hãy xem các phím đang áp dụng trong ứng dụng desktop.", close: "Đóng hướng dẫn bàn phím", region: "Danh sách phím tắt chính", note: "Đây là hướng dẫn cho phần thi trên desktop. Các phím này không thực hiện thao tác thi trên landing page." },
};

export function DesktopKeyboardGuide({ language, open, onOpenChange }: {
  language: InstitutionLanguage; open: boolean; onOpenChange: (open: boolean) => void;
}) {
  const t = copy[language];
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogTrigger asChild><button type="button" className="hero-guide-trigger"><Keyboard size={17} aria-hidden="true" />{t.open}</button></DialogTrigger>
    <DialogContent showCloseButton={false} data-hero-shortcuts>
      <div className="hero-shortcuts-heading"><DialogHeader><DialogTitle>{t.title}</DialogTitle><DialogDescription>{t.intro}</DialogDescription></DialogHeader>
        <DialogClose asChild><button type="button" className="hero-shortcuts-close" aria-label={t.close}><X size={20} aria-hidden="true" /></button></DialogClose>
      </div>
      <div className="hero-shortcuts-scroll" role="region" aria-label={t.region}
        // A list without interactive children needs focus for keyboard scrolling.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}>
        {desktopShortcutGroups.map(group => <section key={group.id} aria-labelledby={`desktop-shortcuts-${group.id}`}>
          <h3 id={`desktop-shortcuts-${group.id}`}>{group.title[language]}</h3>
          <dl>{group.rows.map(row => <div key={row.id} className="hero-shortcut-detail"><dt>{row[language]}{"note" in row && <span>{row.note[language]}</span>}</dt>
            <dd>{row.keys.map(key => <kbd key={key}>{key}</kbd>)}</dd>
          </div>)}</dl>
        </section>)}
        <p className="hero-shortcuts-note">{t.note}</p>
      </div>
    </DialogContent>
  </Dialog>;
}
