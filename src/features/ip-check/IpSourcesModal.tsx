import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { Lang } from '../../types/radar';
import type { IpCheckCopy } from './ipCheckCopy';
import { BUILTIN_SPLIT_PROBES, saveCustomIpSources, testCustomIpSource } from './ipCheckProbes';
import type { CustomCorsIpSource } from './types';

interface IpSourcesModalProps {
  lang: Lang;
  copy: IpCheckCopy;
  builtinSplitEnabled: Record<string, boolean>;
  customSources: CustomCorsIpSource[];
  onToggleBuiltin: (id: string, enabled: boolean) => void;
  onUpdateCustomSources: (next: CustomCorsIpSource[]) => void;
  onClose: () => void;
}

export const IpSourcesModal: React.FC<IpSourcesModalProps> = ({
  lang,
  copy,
  builtinSplitEnabled,
  customSources,
  onToggleBuiltin,
  onUpdateCustomSources,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [ipPath, setIpPath] = useState('ip');
  const [authName, setAuthName] = useState('');
  const [authValue, setAuthValue] = useState('');
  const [testNote, setTestNote] = useState<string>('');

  const handleAdd = async () => {
    const trimmedUrl = url.trim();
    if (!trimmedUrl.startsWith('https://')) {
      setTestNote(lang === 'zh' ? '仅支持 https:// 端点' : 'HTTPS URL required');
      return;
    }
    const nextItem: CustomCorsIpSource = {
      id: `custom-${Date.now()}`,
      name: name.trim() || 'Custom CORS',
      url: trimmedUrl,
      ipPath: ipPath.trim() || 'ip',
      authHeaderName: authName.trim() || undefined,
      authHeaderValue: authValue.trim() || undefined,
      enabled: true,
    };
    const saved = await saveCustomIpSources([...customSources, nextItem]);
    onUpdateCustomSources(saved);
    setName('');
    setUrl('');
    setAuthName('');
    setAuthValue('');
    setTestNote(lang === 'zh' ? '已保存至本地' : 'Saved locally');
  };

  const handleDelete = async (id: string) => {
    const saved = await saveCustomIpSources(customSources.filter((s) => s.id !== id));
    onUpdateCustomSources(saved);
  };

  const handleTest = async (src: CustomCorsIpSource) => {
    setTestNote(lang === 'zh' ? `正在测试 ${src.name}…` : `Testing ${src.name}...`);
    const res = await testCustomIpSource(src);
    setTestNote(
      res.status === 'ok'
        ? `${src.name}: ${res.ip} (${res.latencyMs ?? 0}ms)`
        : `${src.name}: ${res.errorText || res.status}`
    );
  };

  return (
    <div
      data-testid="ip-sources-panel"
      className="rounded-xl border p-2.5 space-y-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--accent)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>{copy.sourcesModalTitle}</span>
        <button type="button" onClick={onClose} className="cursor-pointer p-0.5" style={{ color: 'var(--muted)' }}>
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {BUILTIN_SPLIT_PROBES.map((b) => {
          const checked = builtinSplitEnabled[b.id] !== false;
          return (
            <label
              key={b.id}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] cursor-pointer"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onToggleBuiltin(b.id, e.target.checked)}
              />
              <span>{b.label[lang]}</span>
            </label>
          );
        })}
      </div>

      {customSources.length > 0 && (
        <div className="space-y-1">
          {customSources.map((src) => (
            <div
              key={src.id}
              className="flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[10.5px]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
            >
              <span className="truncate font-medium" style={{ color: 'var(--ink)' }}>{src.name}</span>
              <div className="shrink-0 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleTest(src)}
                  className="rounded border px-1.5 py-0.5 text-[9.5px] cursor-pointer"
                  style={{ borderColor: 'var(--line)', color: 'var(--accent)' }}
                >
                  {copy.testSourceBtn}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(src.id)}
                  className="p-0.5 cursor-pointer text-[#dc2626]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={lang === 'zh' ? '名称 (如 CF Worker)' : 'Name'}
          className="h-7 rounded-md border px-2 outline-none"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        />
        <input
          type="text"
          value={ipPath}
          onChange={(e) => setIpPath(e.target.value)}
          placeholder="JSON IP path (ip)"
          className="h-7 rounded-md border px-2 outline-none"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        />
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://..."
          className="col-span-2 h-7 rounded-md border px-2 outline-none"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        />
        <input
          type="text"
          value={authName}
          onChange={(e) => setAuthName(e.target.value)}
          placeholder={lang === 'zh' ? '可选 Header 名' : 'Optional Header'}
          className="h-7 rounded-md border px-2 outline-none"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        />
        <input
          type="password"
          value={authValue}
          onChange={(e) => setAuthValue(e.target.value)}
          placeholder={lang === 'zh' ? '可选 Token 值' : 'Optional Value'}
          className="h-7 rounded-md border px-2 outline-none"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
          {testNote || copy.privacyFootNote}
        </span>
        <button
          type="button"
          data-testid="ip-add-source-btn"
          onClick={() => void handleAdd()}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[11px] font-semibold cursor-pointer"
          style={{ background: '#285a40', color: '#fffefa' }}
        >
          <Plus className="h-3 w-3" />
          <span>{copy.addSourceBtn}</span>
        </button>
      </div>
    </div>
  );
};
