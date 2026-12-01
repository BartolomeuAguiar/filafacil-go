import { useEffect, useState } from 'react';
import { CheckCircle2, Tag } from 'lucide-react';
import { api } from '../api/client';

export function VersaoPage() {
  const [data, setData] = useState<{
    version: { version: string; codename: string; release_date: string };
    changelog: { version: string; date: string; title: string; changes: string[] }[];
  } | null>(null);

  useEffect(() => {
    api.versao().then(setData).catch(() => {});
  }, []);

  if (!data) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-24 rounded-2xl border border-slate-200/80 bg-white" />
        <div className="h-44 rounded-2xl border border-slate-200/80 bg-white" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <Tag className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Versão {data.version.version}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              {data.version.codename} • Lançamento: {data.version.release_date}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" /> Versão em execução
        </span>
      </div>

      <section className="space-y-4">
        <h2 className="text-base font-bold text-slate-900">Histórico de Atualizações (Changelog)</h2>
        {data.changelog.map((entry) => (
          <article key={entry.version} className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg">
                v{entry.version}
              </span>
              <span className="text-xs font-medium text-slate-400 tabular-nums">{entry.date}</span>
            </div>
            <h3 className="text-base font-bold text-slate-900">{entry.title}</h3>
            <ul className="list-disc pl-5 space-y-1.5 text-sm leading-relaxed text-slate-600">
              {entry.changes.map((c, idx) => (
                <li key={idx}>{c}</li>
              ))}
            </ul>
          </article>
        ))}
      </section>
    </div>
  );
}
