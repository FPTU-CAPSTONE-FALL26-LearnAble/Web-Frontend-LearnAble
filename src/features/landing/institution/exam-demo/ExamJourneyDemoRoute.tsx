import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { CheckCircle2, Hand, RotateCcw, Square, Volume2 } from "lucide-react";
import { AssessmentPlayer } from "@/shared/ui/patterns/exam/AssessmentPlayer";
import type { OptionsView, PlayerControls } from "@/shared/ui/patterns/exam/AssessmentPlayerOptions";
import type { TextScaleOption } from "@/shared/ui/patterns/exam/AssessmentPlayerTextSizeOptions";
import { answerState, type Answers, type PlayerNavigation } from "@/shared/ui/patterns/exam/assessment-player-types";
import { applyContrastTheme, type ContrastTheme } from "@/shared/a11y/contrastTheme";
import { announce } from "@/shared/a11y/announcer";
import { setLocale } from "@/shared/strings/catalog";
import { Button } from "@/shared/ui/primitives/button";
import { Switch } from "@/shared/ui/primitives/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/primitives/dialog";
import { examDemoCopy } from "./copy";
import { CODE_ID, MCQ_ID, UML_ID, demoQuestions, renderLocalDiagram, runDemoCode, sampleCode, sampleDiagram } from "./data";
import { useDemoAudio } from "./useDemoAudio";
import "./exam-journey.css";

type Receipt = { at: string; answers: Answers };
const initialNavigation: PlayerNavigation = { questionId:null, view:"contents", filter:"all" };

/** Public, isolated demo document. Reuses the actual desktop shared player; no live exam endpoints. */
export function ExamJourneyDemoRoute() {
  const [params] = useSearchParams();
  const language = params.get("lang") === "vi" ? "vi" : "en";
  setLocale(language);
  const t = examDemoCopy[language];
  const questions = demoQuestions(language);
  const [answers, setAnswers] = useState<Answers>({});
  const [flagged, setFlagged] = useState<string[]>([]);
  const [navigation, setNavigation] = useState<PlayerNavigation>(initialNavigation);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [optionsView, setOptionsView] = useState<OptionsView>("menu");
  const [contrast, setContrast] = useState<ContrastTheme>("default");
  const [textScale, setTextScale] = useState<TextScaleOption>(100);
  const [timer, setTimer] = useState(true);
  const [readOnOpen, setReadOnOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [attempt, setAttempt] = useState(0);
  const receiptHeading = useRef<HTMLHeadingElement>(null);
  const confirmOrigin = useRef<HTMLElement | null>(null);
  const submitted = useRef(false);
  // Editors deliberately initialise from saved code once. A host example remounts them;
  // ignore the previous editor's final debounce flush during that handoff.
  const insertingExample = useRef<string | null>(null);
  const activeId = navigation.view === "question" && !receipt ? navigation.questionId : null;
  const audio = useDemoAudio(activeId, !receipt && !optionsOpen && !confirmOpen, readOnOpen);
  const answered = questions.filter(q => answerState(answers[q.id])).length;
  const phase = receipt ? 3 : navigation.view === "contents" ? 0 : navigation.view === "review" ? 2 : 1;
  useEffect(() => { insertingExample.current = null; }, [attempt]);
  const insertExample = () => {
    if (activeId !== CODE_ID && activeId !== UML_ID) return;
    insertingExample.current = activeId;
    setAnswers(old=>({...old,[activeId]:activeId===CODE_ID?sampleCode:sampleDiagram}));
    setAttempt(n=>n+1);
  };

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.dataset.contrast;
    const dark = root.classList.contains("dark");
    applyContrastTheme(contrast);
    return () => { if (previous) root.dataset.contrast = previous; else delete root.dataset.contrast; root.classList.toggle("dark", dark); };
  }, [contrast]);
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.getPropertyValue("--text-scale");
    root.style.setProperty("--text-scale", String(textScale / 100));
    return () => { if (previous) root.style.setProperty("--text-scale", previous); else root.style.removeProperty("--text-scale"); };
  }, [textScale]);
  useEffect(() => {
    if (!receipt) return;
    announce(t.submitted);
    const id = requestAnimationFrame(() => receiptHeading.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [receipt, t.submitted]);

  const reviewOrConfirm = () => {
    audio.stop();
    if (navigation.view !== "review") { setNavigation({ ...navigation, view:"review" }); return; }
    confirmOrigin.current = document.activeElement as HTMLElement;
    setConfirmOpen(true);
  };
  const controls: PlayerControls = {
    keyboard: [
      {action:t.next,keys:["Ctrl","→"]}, {action:t.previous,keys:["Ctrl","←"]},
      {action:t.listen,keys:["Ctrl","5"]}, {action:t.audioAll,keys:["Ctrl","Shift","5"]},
      ...["A","B","C","D"].map((letter,i)=>({action:t.listenOption(letter),keys:["Ctrl",String(i+1)]})),
      {action:t.selectHeard,keys:["Ctrl","Enter"]}, {action:t.stopKey,keys:["Esc"]},
      {action:t.help,keys:["F1"]}, {action:t.submitKey,keys:["Ctrl","Shift","Enter"]},
      {action:t.timeKey,keys:["Ctrl","T"]},
    ], gestures:null, notes:[t.note],
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (receipt || confirmOpen) return;
      if (event.key === "Escape") { audio.stop(); return; }
      if (event.key === "F1") { event.preventDefault(); setOptionsView("controls"); setOptionsOpen(true); return; }
      if (optionsOpen || !event.ctrlKey || event.altKey || event.metaKey) return;
      const editing = (event.target as HTMLElement).closest(".cm-editor,textarea,input,[contenteditable=true]");
      if (event.key === "Enter" && event.shiftKey) { event.preventDefault(); reviewOrConfirm(); return; }
      if (editing) return; // CodeMirror owns its editing and run shortcuts.
      if (event.key.toLowerCase() === "t") { event.preventDefault(); announce(t.remaining); return; }
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault(); const index = questions.findIndex(q=>q.id===activeId);
        const next = Math.max(0,Math.min(2,index+(event.key==="ArrowRight"?1:-1)));
        setNavigation({questionId:questions[next].id,view:"question",filter:"all"}); return;
      }
      if (activeId !== MCQ_ID) return;
      if (event.code === "Digit5" || event.key === "5") { event.preventDefault(); audio.play(event.shiftKey ? "all" : "question"); return; }
      if (/^[1-4]$/.test(event.key)) { event.preventDefault(); audio.play((["a","b","c","d"] as const)[Number(event.key)-1]); return; }
      if (event.key === "Enter" && audio.playing && audio.playing !== "question") { event.preventDefault(); setAnswers(old=>({...old,[MCQ_ID]:audio.playing!})); }
    };
    // Review's Ctrl+Shift+Enter takes precedence over the editor's Ctrl+Enter run key.
    window.addEventListener("keydown",onKey,true); return ()=>window.removeEventListener("keydown",onKey,true);
  });

  const clipButton = (key: "question" | "a" | "b" | "c" | "d", label: string, shortcut: string) => <Button type="button" variant="ghost" size="icon-exam" aria-label={audio.playing===key?t.stop:label} title={`${label} (${shortcut})`} aria-keyshortcuts={shortcut.replace("Ctrl","Control")} onClick={()=>audio.playing===key?audio.stop():audio.play(key)}>{audio.playing===key?<Square aria-hidden />:<Volume2 aria-hidden />}</Button>;
  const reset = () => {
    audio.stop(); submitted.current=false; setReceipt(null); setAnswers({}); setFlagged([]); setNavigation(initialNavigation);
    setConfirmOpen(false); setOptionsOpen(false); setReadOnOpen(false); setAttempt(n=>n+1); announce(t.resetNotice);
  };
  const submit = () => {
    if (submitted.current) return;
    submitted.current=true; audio.stop(); setConfirmOpen(false);
    setReceipt({at:new Date().toISOString(),answers:Object.fromEntries(Object.entries(answers).map(([id,value])=>[id,Array.isArray(value)?[...value]:value]))});
  };
  return <div className="exam-journey" data-exam-demo>
    <div className="journey-topbar"><strong>{t.local}</strong><ol aria-label={t.intro}>{t.steps.map((label,index)=><li key={label} aria-current={phase===index?"step":undefined}><span>{index+1}</span>{label}</li>)}</ol><span>{t.badge}</span></div>
    {receipt ? <main className="journey-receipt"><CheckCircle2 className="journey-receipt-icon" size={52} aria-hidden /><h1 ref={receiptHeading} tabIndex={-1}>{t.submitted}</h1><p>{t.submittedNote}</p><section aria-label={t.receipt}><h2>{t.receipt}</h2><dl><dt>{t.recorded}</dt><dd>{questions.filter(q=>answerState(receipt.answers[q.id])).length} / 3</dd><dt>{t.time}</dt><dd>{new Date(receipt.at).toLocaleString(language==="vi"?"vi-VN":"en-GB")}</dd></dl><h3>{t.answerSummary}</h3><ol>{questions.map((q,index)=><li key={q.id}><strong>{index+1}. {q.title}</strong><span>{answerState(receipt.answers[q.id])?t.answered:t.unanswered}</span>{answerState(receipt.answers[q.id])?<pre>{q.id===MCQ_ID ? (q.options?.find(o=>typeof o!=="string"&&o.id===receipt.answers[q.id]) as {text:string}|undefined)?.text : String(receipt.answers[q.id])}</pre>:null}</li>)}</ol></section><Button size="exam" onClick={reset}><RotateCcw aria-hidden />{t.restart}</Button></main> : <div className="journey-player">
      <AssessmentPlayer key={attempt} focusOnMount title={t.name} candidate={{id:"DEMO",name:t.candidate}} exam={{name:t.name,id:"DEMO-03"}}
        status={t.local} timeLimit={timer?{remainingMs:15*60*1000,totalMs:15*60*1000}:undefined}
        questions={questions} answers={answers} flagged={flagged} navigation={navigation} onNavigationChange={setNavigation}
        onAnswerChange={(id,value)=>{if(insertingExample.current!==id)setAnswers(old=>({...old,[id]:value}));}} onToggleFlag={id=>setFlagged(old=>old.includes(id)?old.filter(q=>q!==id):[...old,id])}
        contrast={contrast} onContrastChange={setContrast} textScale={textScale} onTextScaleChange={setTextScale}
        optionsOpen={optionsOpen} onOptionsOpenChange={setOptionsOpen} optionsView={optionsView} onOptionsViewChange={setOptionsView}
        selectedSetting={timer?undefined:"remainingTime"} onSelectSetting={setting=>{if(setting==="remainingTime")setTimer(old=>!old);}}
        controls={controls} controlsShortcut="F1" onGoToSubmission={reviewOrConfirm} interactionLocked={confirmOpen}
        inputModeIndicator={<span className="journey-gesture"><Hand size={17} aria-hidden />{t.gesture}</span>}
        optionsHostSettings={<div className="journey-read-setting"><div><label htmlFor="demo-read-on-open"><strong>{t.readOnOpen}</strong></label><small id="demo-read-on-open-hint">{t.readHint}</small></div><Switch id="demo-read-on-open" aria-describedby="demo-read-on-open-hint" checked={readOnOpen} onCheckedChange={setReadOnOpen} /></div>}
        questionActions={{stem:id=>id===MCQ_ID?clipButton("question",t.listen,"Ctrl+5"):null,option:(id,option)=>id===MCQ_ID?clipButton(option as "a"|"b"|"c"|"d",t.listenOption(option.toUpperCase()),`Ctrl+${["a","b","c","d"].indexOf(option)+1}`):null}}
        feedback={<div className="journey-notice"><span>{t.note}</span>{activeId===MCQ_ID?<small>{t.sampleLanguage}</small>:null}{activeId===CODE_ID||activeId===UML_ID?<div><span>{t.sampleHint}</span><Button size="sm" variant="outline" onClick={insertExample}>{t.sample}</Button></div>:null}{audio.failed?<p role="alert">{t.audioError}</p>:null}</div>}
        onRunCode={runDemoCode} onRenderPlantUml={renderLocalDiagram} />
    </div>}
    <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}><DialogContent closeButtonSize="icon-exam" onCloseAutoFocus={event=>{event.preventDefault();if(!submitted.current)confirmOrigin.current?.focus();}}><DialogHeader><DialogTitle>{t.submitTitle}</DialogTitle><DialogDescription>{t.submitBody}</DialogDescription></DialogHeader><p className="journey-confirm-count">{t.incomplete(answered)}</p><DialogFooter><Button size="exam" variant="outline" onClick={()=>setConfirmOpen(false)}>{t.cancel}</Button><Button size="exam" onClick={submit}>{t.confirm}</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}
