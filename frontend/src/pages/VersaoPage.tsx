import { useEffect, useState } from 'react';
import { Tag } from 'lucide-react';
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
    return <p className="text-sm text-slate-500">Carregando informações de versão...</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
            <Tag className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Versão {data.version.version}</h2>
            <p className="text-sm text-slate-500">
              {data.version.codename} • Lançamento: {data.version.release_date}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900">Notas da Versão (Patch Notes)</h3>
        {data.changelog.map((entry) => (
          <div key={entry.version} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-sm font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md">
                v{entry.version}
              </span>
              <span className="text-xs text-slate-500">{entry.date}</span>
            </div>
            <h4 className="font-semibold text-slate-900">{entry.title}</h4>
            <ul className="list-disc pl-5 space-y-1 text-sm text-slate-600">
              {entry.changes.map((c, idx) => (
                <li key={idx}>{c}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
