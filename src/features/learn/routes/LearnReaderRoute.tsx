import { useLocaleStore } from "@/lib/i18n/localeStore";
import { KeyBadge, shortcut, usePageShortcuts } from "@/lib/a11y/pageShortcuts";
import { ReadingSelect } from "@/components/ReadingSelect";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FastForward,
  Pause,
  Play,
  Rewind,
  Sparkles,
  Square,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import type { LearningMaterial } from "@/api/catalog";
import { getStudentMaterial, getStudentMaterialFileUrl, getStudentMaterialPages } from "@/api/studentLearning";
import { describeError } from "@/app/providers";
import { useLearnCatalogue } from "@/features/learn/api/useLearnLibrary";
import { PageImage } from "@/features/learn/components/PageImage";
import { useReaderShortcuts } from "@/features/learn/hooks/useReaderShortcuts";
import { getProgress, saveProgress } from "@/features/learn/learnProgress";
import { usePageNarration } from "@/features/learn/narration/usePageNarration";
import { languageOf, sentencesOf } from "@/features/learn/pdf/pageText";
import { useMaterialDocument, usePageText, type MaterialDocument } from "@/features/learn/pdf/useMaterialText";
import { CONTROL, FIELD, PANEL, READING } from "@/features/learn/ui";
import { playCue } from "@/lib/a11y/feedback";
import { PageKeys } from "@/lib/a11y/PageKeys";
import { useTtsStore } from "@/lib/a11y/ttsStore";
import { useStoredState } from "@/lib/useStoredState";
import { announce } from "@/shared/a11y/announcer";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { cn } from "@/shared/ui/cn";
import { vi } from "@/shared/strings/vi";

type ReaderPage = { number: number; slideId: string | null; recorded: boolean };

const SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;
const ZOOMS = [100, 150, 200, 300] as const;
/** After the student changes page by hand, the heading is read before the page itself starts. */
const HEADING_PAUSE = 1200;

const LINK =
  "inline-flex min-h-11 w-fit items-center gap-2 text-xl font-bold underline decoration-primary decoration-4 underline-offset-4 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring";

const clock = (seconds: number) => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** The speed the student already chose for LearnAble's voice, as the nearest one offered here. */
const startingSpeed = () => {
  const rate = useTtsStore.getState().rate;
  return String(SPEEDS.reduce((best, speed) => (Math.abs(speed - rate) < Math.abs(best - rate) ? speed : best)));
};

/**
 * One material, a page at a time.
 *
 * Built for listening first: every page can be played (the lecturer's
 * recording, or the device's voice reading the page's text), the next page
 * follows by itself, and three shortcuts work from anywhere on the page. The
 * same text is shown large and reflowed for students who read with
 * magnification, with the original page image one switch away.
 */
export function LearnReaderRoute() {
  const { materialId = "" } = useParams();
  const t = vi.learn.reader;
  const material = useQuery({
    queryKey: ["learn", "material", materialId],
    queryFn: () => getStudentMaterial(materialId),
    meta: { silent: true },
  });
  const slides = useQuery({
    queryKey: ["learn", "pages", materialId],
    queryFn: () => getStudentMaterialPages(materialId),
    meta: { silent: true },
  });
  const catalogue = useLearnCatalogue();
  const file = useMaterialDocument(material.data);

  const title = material.data?.title ?? vi.learn.title;
  useRouteAnnouncer(material.data ? t.pageTitle(material.data.title) : vi.learn.pageTitle, title);
  const navigate = useNavigate();
  usePageShortcuts({ Backspace: () => void navigate("/learn") });

  // The pages the lecturer prepared; without them, the pages of the file itself (read by the device voice).
  const pages = useMemo<ReaderPage[] | null>(() => {
    if (!slides.data) return null;
    if (slides.data.length > 0) {
      return slides.data.map((slide) => ({
        number: slide.slideNumber,
        slideId: slide.slideId,
        recorded: slide.hasPublishedAudio,
      }));
    }
    if (file.status === "loading") return null;
    if (file.status !== "ready") return [];
    return Array.from({ length: file.document.numPages }, (_, index) => ({
      number: index + 1,
      slideId: null,
      recorded: false,
    }));
  }, [slides.data, file]);

  const topic = material.data?.topicId ? catalogue.data?.topics.get(material.data.topicId) : undefined;
  const subjectName = topic ? (catalogue.data?.subjects.get(topic.subjectId) ?? null) : null;
  const error = material.error ?? slides.error;

  return (
    <div className="flex flex-col gap-6 text-lg">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-5">
        <h1 tabIndex={-1} className="text-4xl font-extrabold tracking-tight break-words md:text-5xl">
          {title}
        </h1>
        <Link to="/learn" className={LINK}>
          <ArrowLeft aria-hidden className="size-6" />
          {t.back}
        </Link>
      </header>

      {error ? (
        <div role="alert" className="flex flex-col items-start gap-4 rounded-lg border-4 border-destructive p-5">
          <p className="text-xl font-bold text-destructive">{t.loadError}</p>
          <p>{describeError(error)}</p>
          <button
            type="button"
            onClick={() => void Promise.all([material.refetch(), slides.refetch()])}
            className={CONTROL}
          >
            {vi.common.retry}
          </button>
        </div>
      ) : !material.data || pages === null ? (
        <p role="status" className="text-xl">
          {t.loading}
        </p>
      ) : pages.length === 0 ? (
        <section className={cn(PANEL, "max-w-prose")}>
          <p className="text-xl font-bold">{t.noPages}</p>
          <p>{t.noPagesHint}</p>
          {subjectName && topic ? <AssistantLink subjectId={topic.subjectId} /> : null}
          <OpenFileButton materialId={materialId} />
        </section>
      ) : (
        <Reader
          key={materialId}
          material={material.data}
          pages={pages}
          file={file}
          subjectId={subjectName && topic ? topic.subjectId : null}
          subjectName={subjectName}
          topicName={topic?.name ?? null}
        />
      )}
    </div>
  );
}

function AssistantLink({ subjectId }: { subjectId: string }) {
  return (
    <Link to={`/assistant?course=${encodeURIComponent(subjectId)}`} className={LINK}>
      <Sparkles aria-hidden className="size-6" />
      {vi.learn.reader.askAssistant}
    </Link>
  );
}

/** The link to the file expires within minutes, so it is asked for at the moment the student wants it. */
function OpenFileButton({ materialId }: { materialId: string }) {
  const t = vi.learn.reader;
  const [failed, setFailed] = useState(false);
  const open = async () => {
    setFailed(false);
    // Opened at once, while the browser still counts the click; the address follows.
    const tab = window.open("", "_blank");
    try {
      const url = await getStudentMaterialFileUrl(materialId);
      if (!url) throw new Error("no file");
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.location.assign(url);
      }
    } catch {
      tab?.close();
      setFailed(true);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={() => void open()} className={cn(CONTROL, "w-full justify-start text-left")}>
        <ExternalLink aria-hidden className="size-6 shrink-0" />
        <span>
          {t.openFile}
          <span className="sr-only"> ({t.opensInNewTab})</span>
        </span>
      </button>
      {failed ? (
        <p role="alert" className="font-bold text-destructive">
          {t.openFileError}
        </p>
      ) : null}
    </div>
  );
}

type ReaderProps = {
  material: LearningMaterial;
  pages: ReaderPage[];
  file: MaterialDocument;
  subjectId: string | null;
  subjectName: string | null;
  topicName: string | null;
};

function Reader({ material, pages, file, subjectId, subjectName, topicName }: ReaderProps) {
  const t = vi.learn.reader;
  const { materialId, title } = material;
  const total = pages.length;
  const ids = {
    goTo: useId(),
    speed: useId(),
    auto: useId(),
    autoHint: useId(),
    zoom: useId(),
    source: useId(),
  };

  const [chosenIndex, setIndex] = useState(() => {
    const saved = getProgress(materialId)?.page;
    return Math.max(
      0,
      pages.findIndex((page) => page.number === saved),
    );
  });
  const index = Math.min(chosenIndex, total - 1);
  const page = pages[index];
  const [done, setDone] = useState<number[]>(() => getProgress(materialId)?.done ?? []);
  const finished = done.includes(page.number);

  const [speedText, setSpeedText] = useStoredState<string>("learnable.learn.speed", startingSpeed());
  const speed = SPEEDS.find((option) => String(option) === speedText) ?? 1;
  const [autoContinue, setAutoContinue] = useStoredState<boolean>("learnable.learn.autoContinue", true);
  const [view, setView] = useStoredState<string>("learnable.learn.view", "text");
  const [zoomText, setZoomText] = useStoredState<string>("learnable.learn.zoom", "100");
  const zoom = ZOOMS.find((option) => String(option) === zoomText) ?? 100;

  // The text of the page, from the file.
  const pdf = file.status === "ready" ? file.document : null;
  const text = usePageText(pdf, page.number);
  const paragraphs = pdf && text.status === "ready" ? text.paragraphs : null;
  const textPending = file.status === "loading" || (pdf !== null && text.status === "loading");
  const blocks = useMemo(() => (paragraphs ?? []).map((paragraph) => sentencesOf([paragraph])), [paragraphs]);
  const sentences = useMemo(() => (textPending ? null : blocks.flat()), [textPending, blocks]);
  /** What the page is written in: marks the text for a screen reader. */
  const textLanguage = useMemo(() => languageOf((paragraphs ?? []).join(" ")), [paragraphs]);
  /**
   * The voice that reads the page aloud follows the language the student chose for LearnAble,
   * not a guess from the page: one Vietnamese name on an English slide used to switch the whole
   * page to a Vietnamese voice.
   */
  const locale = useLocaleStore((state) => state.locale);
  const language = locale === "vi" ? "vi-VN" : "en-US";

  useEffect(() => {
    saveProgress(materialId, { page: page.number, title, pages: total });
  }, [materialId, page.number, title, total]);

  const onEnded = useCallback(() => {
    setDone(
      saveProgress(materialId, {
        page: page.number,
        title,
        pages: total,
        done: page.number,
      }).done,
    );
    if (autoContinue && index < total - 1) {
      // No words here: the next page starts talking at once.
      playCue("move");
      setIndex(index + 1);
      return true;
    }
    playCue("done");
    announce(index === total - 1 ? t.audio.endOfMaterial : t.markedDone);
    return false;
  }, [autoContinue, index, materialId, page.number, t, title, total]);

  const { narrator, state, source, active } = usePageNarration({
    key: `${materialId}:${page.number}`,
    slideId: page.slideId,
    recorded: page.recorded,
    sentences,
    language,
    speed,
    onEnded,
  });

  // A page the student opened by hand takes focus on its heading, so a screen reader says where they are.
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);
  useEffect(() => {
    if (!focusHeading.current) return;
    focusHeading.current = false;
    heading.current?.focus();
  }, [index]);

  const go = (next: number, wasActive = active) => {
    if (next < 0 || next >= total) {
      playCue("cancel");
      announce(next < 0 ? t.firstPage : t.lastPage);
      return;
    }
    if (wasActive) narrator.keepPlaying(HEADING_PAUSE);
    focusHeading.current = true;
    setIndex(next);
  };

  const play = () => {
    if (source === "none") {
      announce(t.audio.none);
      return;
    }
    playCue("press");
    narrator.play();
  };
  const pause = () => {
    narrator.pause();
    announce(t.audio.paused);
  };
  const stop = () => {
    narrator.stop();
    playCue("cancel");
    announce(t.audio.stopped);
  };
  const seek = (direction: -1 | 1) => {
    if (!narrator.seek(direction)) return;
    playCue("press");
    // A paused voice says nothing by itself: tell the student which sentence it is on now.
    if (!active && source === "device") {
      announce(t.audio.sentence(narrator.getState().sentence + 1, sentences?.length ?? 0));
    }
  };
  const toggleFinished = () => {
    const update = finished ? { undone: page.number } : { done: page.number };
    setDone(
      saveProgress(materialId, {
        page: page.number,
        title,
        pages: total,
        ...update,
      }).done,
    );
    playCue(finished ? "cancel" : "done");
    announce(finished ? t.markedNotDone : t.markedDone);
  };

  useReaderShortcuts(() => narrator.wantsToPlay, {
    play: (wasActive) => (wasActive ? pause() : play()),
    previousPage: (wasActive) => go(index - 1, wasActive),
    nextPage: (wasActive) => go(index + 1, wasActive),
    stop: () => {
      if (state.status === "idle") return false;
      stop();
      return true;
    },
  });

  // Headset and keyboard media keys, where the browser passes them on.
  const media = useRef({
    play,
    pause,
    previous: () => go(index - 1),
    next: () => go(index + 1),
  });
  useEffect(() => {
    media.current = {
      play,
      pause,
      previous: () => go(index - 1),
      next: () => go(index + 1),
    };
  });
  useEffect(() => {
    if (!("mediaSession" in navigator)) return undefined;
    const session = navigator.mediaSession;
    const handlers: [MediaSessionAction, () => void][] = [
      ["play", () => media.current.play()],
      ["pause", () => media.current.pause()],
      ["previoustrack", () => media.current.previous()],
      ["nexttrack", () => media.current.next()],
    ];
    const set = (action: MediaSessionAction, handler: (() => void) | null) => {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // This browser does not offer that key.
      }
    };
    handlers.forEach(([action, handler]) => set(action, handler));
    return () => handlers.forEach(([action]) => set(action, null));
  }, []);
  useEffect(() => {
    if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.pageHeading(page.number, total),
      album: title,
    });
  }, [page.number, t, title, total]);

  const canSeek = source === "recorded" ? state.time !== null : source === "device";
  const position =
    source === "recorded" && state.time
      ? {
          text: t.audio.time(clock(state.time.at), clock(state.time.total)),
          percent: state.time.total ? (state.time.at / state.time.total) * 100 : 0,
        }
      : source === "device" && sentences?.length
        ? {
            text: t.audio.sentence(state.sentence + 1, sentences.length),
            percent: ((state.sentence + (active ? 1 : 0)) / sentences.length) * 100,
          }
        : null;
  const statusWord =
    state.status === "playing"
      ? t.audio.playing
      : state.status === "paused"
        ? t.audio.paused
        : state.status === "loading"
          ? t.audio.loading
          : null;
  const sourceText =
    source === "recorded"
      ? t.audio.recorded
      : source === "device"
        ? t.audio.device
        : source === "none"
          ? t.audio.none
          : t.textLoading;
  const textNote =
    file.status === "notPdf"
      ? t.textNotPdf(material.materialType)
      : textPending
        ? t.textLoading
        : !paragraphs
          ? t.textUnavailable
          : paragraphs.length === 0
            ? t.textEmpty
            : null;
  const showImage = view === "image" && pdf !== null;
  // The sentence being read is marked in the text, for students who follow along by eye.
  const reading = source === "device" && state.status !== "idle" ? state.sentence : -1;
  const sentenceStart = blocks.map((_, block) => blocks.slice(0, block).reduce((sum, list) => sum + list.length, 0));

  return (
    <>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* What this is, and where in it the student is. */}
          <section aria-labelledby="reader-about" className={PANEL}>
            <h2 id="reader-about" className="text-2xl font-extrabold tracking-tight">
              {t.aboutTitle}
            </h2>
            <dl className="flex flex-col gap-3">
              {subjectName ? (
                <div>
                  <dt className="font-bold">{t.subject}</dt>
                  <dd className="break-words">{subjectName}</dd>
                </div>
              ) : null}
              {topicName ? (
                <div>
                  <dt className="font-bold">{t.topic}</dt>
                  <dd className="break-words">{topicName}</dd>
                </div>
              ) : null}
            </dl>
            {material.description ? <p className="break-words">{material.description}</p> : null}
            <p>{vi.learn.typeAndPages(material.materialType, vi.learn.pagesCount(total))}</p>
            <div className="flex flex-col gap-2">
              <label htmlFor={ids.goTo} className="text-xl font-bold">
                {t.goToPage}
              </label>
              <ReadingSelect
                id={ids.goTo}
                label={t.goToPage}
                value={String(index)}
                onChange={(value) => go(Number(value))}
                fieldClassName={FIELD}
                options={pages.map((option, optionIndex) => ({
                  value: String(optionIndex),
                  label: t.pageOption(option.number, option.recorded, done.includes(option.number)),
                }))}
              />
            </div>
            <p className="font-bold">
              {t.progress(done.filter((number) => pages.some((p) => p.number === number)).length, total)}
            </p>
          </section>

          {/* How it is read. */}
          <section aria-labelledby="reader-options" className={PANEL}>
            <h2 id="reader-options" className="text-2xl font-extrabold tracking-tight">
              {t.optionsTitle}
            </h2>
            <div className="flex flex-col gap-2">
              <label htmlFor={ids.speed} className="text-xl font-bold">
                {t.speed}
              </label>
              <select
                id={ids.speed}
                value={String(speed)}
                onChange={(event) => {
                  setSpeedText(event.target.value);
                  announce(t.speedChanged(Number(event.target.value)));
                }}
                className={FIELD}
              >
                {SPEEDS.map((option) => (
                  <option key={option} value={String(option)}>
                    {t.speedOption(option)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={ids.auto} className="flex min-h-11 cursor-pointer items-center gap-3 text-xl font-bold">
                <input
                  id={ids.auto}
                  type="checkbox"
                  checked={autoContinue}
                  onChange={(event) => setAutoContinue(event.target.checked)}
                  aria-describedby={ids.autoHint}
                  className="size-7 shrink-0 accent-foreground"
                />
                {t.autoContinue}
              </label>
              <p id={ids.autoHint}>{t.autoContinueHint}</p>
            </div>
            {subjectId ? <AssistantLink subjectId={subjectId} /> : null}
            {material.hasManagedFile === false ? null : <OpenFileButton materialId={materialId} />}
          </section>
        </div>

        {/* The page itself, to hear and to read. */}
        <section aria-labelledby="reader-page" className="flex min-w-0 flex-col gap-5">
          <h2
            id="reader-page"
            ref={heading}
            tabIndex={-1}
            className="text-3xl font-extrabold tracking-tight focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            {t.pageHeading(page.number, total)}
          </h2>

          <div role="group" aria-label={t.audio.label} aria-describedby={ids.source} className={PANEL}>
            <p id={ids.source} className="text-xl">
              {sourceText}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => (active ? pause() : play())}
                aria-disabled={source === "none" || undefined}
                className={cn(CONTROL, "min-h-20 bg-primary text-2xl text-primary-foreground sm:col-span-2")}
                {...shortcut("K")}
              >
                <KeyBadge value="K" />
                {active ? <Pause aria-hidden className="size-8" /> : <Play aria-hidden className="size-8" />}
                {active ? t.audio.pause : state.status === "paused" ? t.audio.resume : t.audio.play}
              </button>
              <button type="button" onClick={() => seek(-1)} aria-disabled={!canSeek || undefined} className={CONTROL} {...shortcut("J")}>
                <KeyBadge value="J" />
                <Rewind aria-hidden className="size-6" />
                {source === "device" ? t.audio.backSentence : t.audio.back}
              </button>
              <button type="button" onClick={() => seek(1)} aria-disabled={!canSeek || undefined} className={CONTROL} {...shortcut("L")}>
                <KeyBadge value="L" />
                {source === "device" ? t.audio.forwardSentence : t.audio.forward}
                <FastForward aria-hidden className="size-6" />
              </button>
              <button
                type="button"
                onClick={() => go(index - 1)}
                aria-disabled={index === 0 || undefined}
                className={CONTROL}
                {...shortcut("P")}
              >
                <KeyBadge value="P" />
                <ChevronLeft aria-hidden className="size-6" />
                {t.previousPage}
              </button>
              <button
                type="button"
                onClick={() => go(index + 1)}
                aria-disabled={index === total - 1 || undefined}
                className={CONTROL}
                {...shortcut("N")}
              >
                <KeyBadge value="N" />
                {t.nextPage}
                <ChevronRight aria-hidden className="size-6" />
              </button>
              <button
                type="button"
                onClick={stop}
                aria-disabled={state.status === "idle" || undefined}
                className={CONTROL}
                {...shortcut("S")}
              >
                <KeyBadge value="S" />
                <Square aria-hidden className="size-6" />
                {t.audio.stop}
              </button>
              <button type="button" onClick={toggleFinished} className={CONTROL} {...shortcut("F")}>
                <KeyBadge value="F" />
                {finished ? <Check aria-hidden className="size-6" /> : null}
                {finished ? t.markedDone : t.markDone}
              </button>
            </div>

            {statusWord || position ? (
              <div className="flex flex-col gap-2">
                <p className="text-xl">
                  {statusWord ? <strong>{statusWord}</strong> : null}
                  {statusWord && position ? " · " : null}
                  {position?.text}
                </p>
                {position ? (
                  <div
                    role="progressbar"
                    aria-label={t.positionLabel}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(position.percent)}
                    aria-valuetext={position.text}
                    className="h-4 overflow-hidden rounded-full border-2 border-foreground bg-background"
                  >
                    <div className="h-full bg-foreground" style={{ width: `${Math.min(100, position.percent)}%` }} />
                  </div>
                ) : null}
              </div>
            ) : null}
            {state.status === "error" || state.recordingFailed ? (
              <p role="alert" className="font-bold text-destructive">
                {t.audio.error}
              </p>
            ) : null}
          </div>

          {/* Two ways to see the page: the text taken out of the file, or the file's own page. */}
          {pdf ? (
            <div role="group" aria-label={t.view} className={PANEL}>
              <p aria-hidden className="text-xl font-bold">
                {t.view}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["text", "image"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={view === option}
                    onClick={() => setView(option)}
                    className={cn(CONTROL, "px-3", view === option && "bg-foreground text-background")}
                  >
                    {view === option ? <Check aria-hidden className="size-6" /> : null}
                    {option === "text" ? t.viewText : t.viewImage}
                  </button>
                ))}
              </div>
              <p>{t.viewHint}</p>
              {view === "image" ? (
                <div className="flex flex-col gap-2 sm:max-w-xs">
                  <label htmlFor={ids.zoom} className="text-xl font-bold">
                    {t.zoom}
                  </label>
                  <select
                    id={ids.zoom}
                    value={String(zoom)}
                    onChange={(event) => setZoomText(event.target.value)}
                    className={FIELD}
                  >
                    {ZOOMS.map((option) => (
                      <option key={option} value={String(option)}>
                        {t.zoomOption(option)}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          ) : null}

          {showImage && pdf ? <PageImage document={pdf} pageNumber={page.number} zoom={zoom} /> : null}

          {/* With the original file on screen, the text stays for a screen reader only. */}
          <section aria-labelledby="reader-text" className={cn("flex flex-col gap-4", showImage && "sr-only")}>
            <h3 id="reader-text" className="text-2xl font-extrabold tracking-tight">
              {t.textTitle}
            </h3>
            {textNote ? (
              <p className={cn(PANEL, "max-w-prose")}>{textNote}</p>
            ) : (
              <div
                lang={textLanguage === "vi-VN" ? "vi" : "en"}
                className={cn(READING, "flex max-w-[70ch] flex-col gap-5 break-words")}
              >
                {blocks.map((block, blockIndex) => (
                  <p key={blockIndex}>
                    {block.map((sentence, offset) => {
                      const current = sentenceStart[blockIndex] + offset === reading;
                      return (
                        <span
                          key={offset}
                          className={
                            current
                              ? "bg-primary text-primary-foreground underline decoration-4 underline-offset-4"
                              : undefined
                          }
                        >
                          {sentence}{" "}
                        </span>
                      );
                    })}
                  </p>
                ))}
              </div>
            )}
          </section>
        </section>
      </div>

      <PageKeys
        keys={[
          // Each key is also shown on its button. The older chords (Ctrl+Space, Ctrl+Shift+← →, Esc) still work.
          ["K", t.keys.play],
          ["J L", t.keys.seek],
          ["P N", t.keys.pages],
          ["S", t.keys.stop],
          ["F", t.keys.finished],
        ]}
        navigation={[["Backspace", vi.app.keys.back]]}
      />
    </>
  );
}
