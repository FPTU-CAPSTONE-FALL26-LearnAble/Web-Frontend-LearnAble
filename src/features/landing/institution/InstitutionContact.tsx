import { useId, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, CircleAlert, CircleCheck } from "lucide-react";
import { submitContactRequest } from "@/api/universityContact";
import { ApiFailure } from "@/api/client";
import { institutionContent, type InstitutionLanguage } from "./institutionContent";

export function InstitutionContact({ language }: { language: InstitutionLanguage }) {
  const t = institutionContent[language].form;
  const id = useId();
  const lock = useRef(false);
  const successHeading = useRef<HTMLHeadingElement>(null);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<"invalid" | "rate" | "failed" | null>(null);
  const [receipt, setReceipt] = useState("");
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    if (!["university", "name", "email", "phone", "message"].every(key => value(key)) || value("phone").replace(/\D/g, "").length < 7 || !data.get("consent")) {
      setFailure("invalid");
      return;
    }
    lock.current = true;
    setSending(true);
    setFailure(null);
    try {
      const response = await submitContactRequest({ universityName: value("university"), contactName: value("name"), contactEmail: value("email"), contactPhone: value("phone"), message: `Demo / implementation enquiry\nPreferred language: ${language}\nConsent to follow-up: Yes\n\n${value("message")}` });
      setReceipt(response.requestId);
      requestAnimationFrame(() => successHeading.current?.focus());
    } catch (error) {
      setFailure(error instanceof ApiFailure && error.detail.kind === "server" && error.detail.status === 429 ? "rate" : "failed");
    } finally { lock.current = false; setSending(false); }
  }
  return <div className="institution-contact-form">
    {receipt ? <div role="status" className="institution-contact-success"><CircleCheck aria-hidden size={40} /><h3 tabIndex={-1} ref={successHeading}>{t.success}</h3><p>{t.successBody}</p><p className="institution-receipt">{t.reference}: {receipt}</p><button type="button" className="institution-button institution-button-secondary" onClick={() => setReceipt("")}>{t.again}</button></div> : <form onSubmit={event => void send(event)} aria-labelledby={`${id}-title`} aria-busy={sending}>
      <h3 id={`${id}-title`}>{t.title}</h3><p className="institution-small">{t.required}</p>
      <fieldset disabled={sending} className="institution-form-grid">
        <div className="institution-form-wide"><label htmlFor={`${id}-university`}>{t.university}</label><input id={`${id}-university`} name="university" autoComplete="organization" required maxLength={250} /></div>
        <div><label htmlFor={`${id}-name`}>{t.name}</label><input id={`${id}-name`} name="name" autoComplete="name" required maxLength={150} /></div>
        <div><label htmlFor={`${id}-email`}>{t.email}</label><input id={`${id}-email`} name="email" type="email" autoComplete="email" required maxLength={254} /></div>
        <div className="institution-form-wide"><label htmlFor={`${id}-phone`}>{t.phone}</label><input id={`${id}-phone`} name="phone" type="tel" autoComplete="tel" required pattern="[+0-9 ()\.\-]{7,30}" maxLength={30} /></div>
        <div className="institution-form-wide"><label htmlFor={`${id}-message`}>{t.message}</label><textarea id={`${id}-message`} name="message" rows={3} required maxLength={3500} aria-describedby={`${id}-hint`} /><p id={`${id}-hint`} className="institution-small">{t.messageHint}</p></div>
        <label className="institution-form-wide institution-consent"><input type="checkbox" name="consent" required />{t.consent}</label>
      </fieldset>
      {failure ? <p role="alert" className="institution-form-error"><CircleAlert aria-hidden size={20} />{t[failure]}</p> : null}
      <button disabled={sending} className="institution-button institution-button-primary" type="submit">{sending ? t.pending : t.submit}<ArrowUpRight aria-hidden size={18} /></button>
    </form>}
  </div>;
}
