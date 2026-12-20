import { useState } from "react";
import { ArrowRight, ExternalLink, Monitor, Play } from "lucide-react";
import { examDemoCopy } from "./exam-demo/copy";
import type { DemoLanguage } from "./exam-demo/data";
import "./InstitutionDemo.css";

export function InstitutionDemo({ language }: { language: DemoLanguage }) {
  const t = examDemoCopy[language];
  const [started, setStarted] = useState(false);
  const source = `/demo/exam-journey?lang=${language}`;
  return <div className="institution-exam-demo">
    <div className="institution-demo-toolbar"><span><Monitor size={19} aria-hidden /><strong>{t.name}</strong><small>{t.local}</small></span><a href={source} target="_blank" rel="noopener noreferrer">{t.open}<ExternalLink size={16} aria-hidden /></a></div>
    {started ? <iframe key={language} className="institution-demo-frame" src={source} title={t.frame} allow="autoplay" /> : <div className="institution-demo-launch">
      <div><p>{t.badge}</p><h3>{t.intro}</h3><p>{t.introBody}</p><ol>{t.steps.map((step,i)=><li key={step}><span>{i+1}</span>{step}{i<3?<ArrowRight size={16} aria-hidden />:null}</li>)}</ol><button type="button" className="institution-button institution-button-primary" onClick={()=>setStarted(true)}><Play size={18} aria-hidden />{t.start}</button></div>
      <div className="institution-demo-formats" aria-hidden><span>01 <strong>{language==="vi"?"Trắc nghiệm":"Multiple choice"}</strong><small>A · B · C · D</small></span><span>02 <strong>Coding</strong><code>int main(void)</code></span><span>03 <strong>PlantUML</strong><code>@startuml</code></span></div>
    </div>}
    <p className="institution-demo-disclaimer">{t.note}</p>
  </div>;
}