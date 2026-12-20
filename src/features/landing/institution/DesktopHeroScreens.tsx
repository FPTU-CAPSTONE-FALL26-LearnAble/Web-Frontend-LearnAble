import { useEffect, useRef, useState } from "react";
import { ArrowRight, Contrast, Keyboard, Monitor, Pause, Play, Volume2 } from "lucide-react";
import type { InstitutionLanguage } from "./institutionContent";
import { DesktopKeyboardGuide } from "./DesktopKeyboardGuide";
import "./desktop-hero-screens.css";

const copy = {
  en: {
    app: "THE STUDENT DESKTOP APP", main: "An exam they can make their own.",
    contrast: "High-contrast exam view", keyboard: "Keyboard controls", exam: "Light exam view",
    contrastAlt: "Actual LearnAble desktop exam in yellow-on-black contrast with English questions, audio controls and a question map.",
    examAlt: "Actual LearnAble desktop exam in its light theme with English questions and answer controls.",
    open: "Hover, focus or tap to bring forward", pause: "Pause screen rotation", resume: "Resume screen rotation",
    hint: "Explore each screen. Make room for every learner.",
    source: "Exam captures from LearnAble Desktop · Keyboard guide illustrated",
    guide: "Your exam, at your fingertips.", hear: "Hear the question", next: "Next question", stop: "Stop audio", all: "Full keyboard guide",
  },
  vi: {
    app: "ỨNG DỤNG DESKTOP CHO SINH VIÊN", main: "Làm bài theo cách phù hợp với mình.",
    contrast: "Màn hình thi tương phản cao", keyboard: "Hướng dẫn bàn phím", exam: "Màn hình thi nền sáng",
    contrastAlt: "Giao diện thi thật của LearnAble desktop với chữ vàng trên nền đen, câu hỏi tiếng Anh, nút nghe và bản đồ câu hỏi.",
    examAlt: "Giao diện thi thật của LearnAble desktop ở chế độ nền sáng với câu hỏi tiếng Anh và các lựa chọn đáp án.",
    open: "Rê chuột, dùng bàn phím hoặc chạm để đưa thẻ ra trước", pause: "Dừng tự chuyển màn hình", resume: "Tiếp tục tự chuyển màn hình",
    hint: "Khám phá từng màn hình. Mở cơ hội cho mọi người học.",
    source: "Ảnh thi từ LearnAble Desktop · Hướng dẫn bàn phím minh họa",
    guide: "Chủ động làm bài bằng bàn phím.", hear: "Nghe câu hỏi", next: "Câu tiếp theo", stop: "Dừng âm thanh", all: "Hướng dẫn đầy đủ",
  },
};
const cards = ["contrast", "exam", "keyboard"] as const;
type Card = typeof cards[number];
const icons = { contrast: Monitor, exam: Contrast, keyboard: Keyboard };
const root = "/assets/landing/desktop-434a861-en";

function KeyboardGuide({ language }: { language: InstitutionLanguage }) {
  const t = copy[language];
  return <span className="hero-keyboard-guide">
    <span className="hero-keyboard-intro"><Keyboard size={28} aria-hidden="true" /><span>{t.guide}</span></span>
    {[
      { label: t.hear, keys: ["Ctrl", "5"], Icon: Volume2 },
      { label: t.next, keys: ["Ctrl", "→"], Icon: ArrowRight },
      { label: t.stop, keys: ["Esc"], Icon: Pause },
      { label: t.all, keys: ["F1"], Icon: Keyboard },
    ].map(({ label, keys, Icon }) => <span className="hero-keyboard-row" key={label}><Icon size={17} aria-hidden="true" /><span>{label}</span><span className="hero-keycaps">{keys.map(key => <kbd key={key}>{key}</kbd>)}</span></span>)}
  </span>;
}

export function DesktopHeroScreens({ language }: { language: InstitutionLanguage }) {
  const t = copy[language];
  const stage = useRef<HTMLDivElement>(null);
  const pointerChoice = useRef<{ x: number; y: number } | null>(null);
  const [front, setFront] = useState<Card>("contrast");
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [paused, setPaused] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [visible, setVisible] = useState(true);
  const [reduced, setReduced] = useState(() => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media?.matches ?? false);
    media?.addEventListener("change", update);
    let inView = true;
    const visibility = () => setVisible(inView && !document.hidden);
    document.addEventListener("visibilitychange", visibility);
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
      inView = entries[0]?.isIntersecting ?? false;
      visibility();
    });
    if (stage.current) observer?.observe(stage.current);
    return () => { media?.removeEventListener("change", update); document.removeEventListener("visibilitychange", visibility); observer?.disconnect(); };
  }, []);
  useEffect(() => {
    if (paused || reduced || hovered || focused || !visible || guideOpen) return;
    const timer = window.setInterval(() => setFront(current => cards[(cards.indexOf(current) + 1) % cards.length]), 6000);
    return () => window.clearInterval(timer);
  }, [paused, reduced, hovered, focused, visible, guideOpen]);
  const body = (card: Card) => card === "keyboard" ? <KeyboardGuide language={language} /> : <img src={`${root}/${card}-${language}.png`} width={1200} height={780} alt={card === "contrast" ? t.contrastAlt : t.examAlt} fetchPriority={card === "contrast" ? "high" : "auto"} />;
  return <figure className="desktop-hero-scenes">
    <div className="desktop-hero-heading"><p><Monitor size={15} aria-hidden="true" />{t.app}</p><h2>{t.main}</h2></div>
    <div className="desktop-hero-stage" ref={stage} data-front={front}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => { setHovered(false); pointerChoice.current = null; }}
      onMouseMove={event => {
        // Moving cards must not select one another beneath a stationary pointer.
        // Only actual pointer movement, focus or a tap can choose another card.
        const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>(".desktop-hero-card") : null;
        const card = target?.getAttribute("data-card") as Card | undefined;
        const previous = pointerChoice.current;
        if (card && card !== front && (!previous || Math.hypot(event.clientX - previous.x, event.clientY - previous.y) >= 12)) {
          pointerChoice.current = { x: event.clientX, y: event.clientY };
          setFront(card);
        }
      }}
      onFocusCapture={() => setFocused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
      <span className="desktop-hero-backdrop" aria-hidden="true" />
      {cards.map((card, index) => {
        const Icon = icons[card];
        const slot = (index - cards.indexOf(front) + cards.length) % cards.length;
        return <button type="button" key={card} className="desktop-hero-card" data-card={card} data-slot={slot}
          aria-label={`${t[card]} — ${t.open}`} aria-pressed={front === card}
          onFocus={() => setFront(card)} onClick={() => setFront(card)}>
          <span className="desktop-card-title"><Icon size={17} aria-hidden="true" /><span>{t[card]}</span><ArrowRight size={15} aria-hidden="true" /></span>
          <span className="desktop-card-body">{body(card)}</span>
        </button>;
      })}
    </div>
    <figcaption><span><strong>{t.hint}</strong><span>{t.source}</span></span>
      <div className="hero-screen-actions"><DesktopKeyboardGuide language={language} open={guideOpen} onOpenChange={setGuideOpen} />
      <button type="button" className="hero-rotation-control" onClick={() => setPaused(value => !value)} disabled={reduced} aria-label={paused ? t.resume : t.pause} aria-pressed={paused || reduced}>
        {paused || reduced ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}<span>{paused ? t.resume : t.pause}</span>
      </button>
      </div>
    </figcaption>
  </figure>;
}
