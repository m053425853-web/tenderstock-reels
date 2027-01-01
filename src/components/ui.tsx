"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { countries, countryName } from "@/lib/i18n";
import { explain } from "@/lib/errors";
import { useApp } from "./session";
import { LegalLinks } from "./shell";

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{children(id)}{hint && <small>{hint}</small>}</div>;
}

type InputProps = React.ComponentProps<"input"> & { label: string; hint?: string };
export const Input = ({ label, hint, ...p }: InputProps) => <Field label={label} hint={hint}>{(id) => <input id={id} {...p} />}</Field>;
export const Area = ({ label, ...p }: React.ComponentProps<"textarea"> & { label: string }) => <Field label={label}>{(id) => <textarea id={id} rows={4} {...p} />}</Field>;
export const Select = ({ label, options, ...p }: React.ComponentProps<"select"> & { label: string; options: [string, string][] }) => (
  <Field label={label}>{(id) => <select id={id} {...p}>{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>}</Field>
);

export function Chips({ label, options, value, onChange }: { label: string; options: [string, string][]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset className="field"><legend>{label}</legend><div className="chips">
      {options.map(([v, n]) => <button type="button" key={v} className="chip" aria-pressed={value.includes(v)} onClick={() => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])}>{n}</button>)}
    </div></fieldset>
  );
}

export function useCountryOptions(): [string, string][] {
  const { lang } = useApp();
  return countries.map((c) => [c, countryName(c, lang)]);
}

// Adds countries one at a time, shown as removable chips
export function CountryPicker({ label, value, onChange }: { label: string; value: string[]; onChange: (v: string[]) => void }) {
  const { lang, t } = useApp(), options = useCountryOptions();
  return (
    <Field label={label}>{(id) => <>
      <select id={id} value="" onChange={(e) => onChange([...value, e.target.value])}>
        <option value="">{value.length ? "+" : t.any}</option>
        {options.filter(([c]) => !value.includes(c)).map(([c, n]) => <option key={c} value={c}>{n}</option>)}
      </select>
      {!!value.length && <div className="chips">{value.map((c) => <button type="button" key={c} className="chip" aria-pressed aria-label={`${t.remove} ${countryName(c, lang)}`} onClick={() => onChange(value.filter((x) => x !== c))}>{countryName(c, lang)} <X size={14} /></button>)}</div>}
    </>}</Field>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), { t } = useApp(), id = useId();
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sheet-in"><header><h2 id={id}>{title}</h2><button className="icon" aria-label={t.close} onClick={onClose}><X /></button></header>{children}</div>
    </dialog>
  );
}

// Runs an action with a busy state and shows a message when it fails
export function useAction() {
  const [busy, setBusy] = useState(false), { toast } = useApp();
  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch (e) { console.error(e); toast(explain(e)); } finally { setBusy(false); }
  };
  return [busy, run] as const;
}
export const must = <T,>(r: { data: T; error: unknown }): T => { if (r.error) throw r.error; return r.data; };

export function Page({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  return <main id="main" className={`page${wide ? " wide" : ""}`}><h1>{title}</h1>{children}<footer className="foot"><LegalLinks /></footer></main>;
}

// Shows children only to signed-in people
export function Private({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  const { ready, profile, t, needLogin } = useApp();
  return <Page title={title} wide={wide}>{!ready ? <p role="status">{t.loading}</p> : profile ? children : <div className="empty"><p>{t.needLogin}</p><button className="btn" onClick={needLogin}>{t.login}</button></div>}</Page>;
}

export function Empty({ text }: { text?: string }) {
  const { t, lang } = useApp();
  return <div className="empty"><p>{text ?? t.empty}</p><Link className="btn ghost" href={`/${lang}`}>{t.goFeed}</Link></div>;
}
