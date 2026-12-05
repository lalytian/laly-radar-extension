import React, { useMemo, useState } from 'react';
import { ExternalLink, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { Lang } from '../../types/radar';
import type { IpCheckCopy } from './ipCheckCopy';
import {
  normalizeSiteUrl,
  resetIpCheckSites,
  saveIpCheckSites,
} from './ipCheckSitesStore';
import type { IpCheckSiteCategory, IpCheckSiteItem } from './types';

interface IpCheckSitesPanelProps {
  lang: Lang;
  copy: IpCheckCopy;
  sites: IpCheckSiteItem[];
  onUpdateSites: (next: IpCheckSiteItem[]) => void;
}

const CATEGORIES: readonly IpCheckSiteCategory[] = ['overall', 'purity', 'leak', 'route', 'custom'];

export const IpCheckSitesPanel: React.FC<IpCheckSitesPanelProps> = ({
  lang,
  copy,
  sites,
  onUpdateSites,
}) => {
  const [filter, setFilter] = useState<'all' | IpCheckSiteCategory>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState<IpCheckSiteCategory>('custom');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');

  const filteredSites = useMemo(
    () => (filter === 'all' ? sites : sites.filter((s) => s.category === filter)),
    [filter, sites]
  );

  const openAdd = () => {
    setEditingId(null);
    setName('');
    setUrl('');
    setCategory('custom');
    setNote('');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (site: IpCheckSiteItem) => {
    setEditingId(site.id);
    setName(site.name);
    setUrl(site.url);
    setCategory(site.category);
    setNote(site.note || '');
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = normalizeSiteUrl(url);
    if (!cleanUrl) {
      setFormError(copy.siteInvalidUrl);
      return;
    }
    const cleanName = name.trim() || new URL(cleanUrl).hostname;
    const item: IpCheckSiteItem = {
      id: editingId || `site-${Date.now()}`,
      name: cleanName,
      url: cleanUrl,
      category,
      note: note.trim() || undefined,
    };
    const next = editingId
      ? sites.map((s) => (s.id === editingId ? item : s))
      : [...sites, item];
    const saved = await saveIpCheckSites(next);
    onUpdateSites(saved);
    setFormOpen(false);
    setEditingId(null);
  };

  const handleDelete = async (id: string) => {
    const saved = await saveIpCheckSites(sites.filter((s) => s.id !== id));
    onUpdateSites(saved);
  };

  const handleReset = async () => {
    const restored = await resetIpCheckSites();
    onUpdateSites(restored);
    setFilter('all');
    setFormOpen(false);
  };

  return (
    <div data-testid="ip-sites-panel" className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap gap-1">
          {(['all', ...CATEGORIES] as const).map((cat) => {
            const active = filter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className="rounded-md border px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                style={{
                  background: active ? '#285a40' : 'var(--paper)',
                  borderColor: active ? '#285a40' : 'var(--line)',
                  color: active ? '#fffefa' : 'var(--muted)',
                }}
              >
                {copy.siteCategories[cat]}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="ip-sites-reset-btn"
            onClick={() => void handleReset()}
            className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[10.5px] font-medium cursor-pointer"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            <RotateCcw className="h-3 w-3" />
            <span>{copy.resetSitesBtn}</span>
          </button>
          <button
            type="button"
            data-testid="ip-sites-add-btn"
            onClick={openAdd}
            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[10.5px] font-semibold cursor-pointer"
            style={{ background: '#285a40', color: '#fffefa' }}
          >
            <Plus className="h-3 w-3" />
            <span>{copy.addSiteBtn}</span>
          </button>
        </div>
      </div>

      {formOpen && (
        <form
          data-testid="ip-sites-form"
          onSubmit={(e) => void handleSave(e)}
          className="rounded-xl border p-2.5 space-y-1.5"
          style={{ background: 'var(--paper)', borderColor: 'var(--accent)' }}
        >
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={lang === 'zh' ? '站点名称 (如 Ping0)' : 'Site name'}
              className="h-7 rounded-md border px-2 outline-none"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as IpCheckSiteCategory)}
              className="h-7 rounded-md border px-2 outline-none"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {copy.siteCategories[cat]}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/"
              className="col-span-2 h-7 rounded-md border px-2 outline-none"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={lang === 'zh' ? '可选备注 (检测重点)' : 'Optional note'}
              className="col-span-2 h-7 rounded-md border px-2 outline-none"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
          </div>
          {formError && <div className="text-[10px] text-[#dc2626]">{formError}</div>}
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="h-6 rounded-md border px-2 text-[10.5px] cursor-pointer"
              style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
            >
              {copy.cancelBtn}
            </button>
            <button
              type="submit"
              data-testid="ip-sites-save-btn"
              className="h-6 rounded-md px-2.5 text-[10.5px] font-semibold cursor-pointer"
              style={{ background: '#285a40', color: '#fffefa' }}
            >
              {copy.saveSiteBtn}
            </button>
          </div>
        </form>
      )}

      {filteredSites.length === 0 ? (
        <div
          className="rounded-xl border p-4 text-center text-[11px]"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {copy.noSitesHint}
        </div>
      ) : (
        <div className="space-y-1.5">
          {filteredSites.map((site) => (
            <div
              key={site.id}
              data-testid="ip-site-card"
              className="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
            >
              <a
                href={site.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 flex-1 group"
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-[11.5px] font-bold truncate group-hover:underline" style={{ color: 'var(--ink)' }}>
                    {site.name}
                  </span>
                  <ExternalLink className="h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span
                    className="rounded px-1.5 py-0.5 text-[9.5px] font-medium shrink-0"
                    style={{ background: 'var(--soft)', color: 'var(--accent)' }}
                  >
                    {copy.siteCategories[site.category]}
                  </span>
                </div>
                <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--muted)' }}>
                  {site.note ? `${site.note} · ` : ''}
                  {site.url}
                </div>
              </a>

              <div className="shrink-0 flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Edit"
                  onClick={() => openEdit(site)}
                  className="p-1 rounded-md cursor-pointer"
                  style={{ color: 'var(--muted)' }}
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label="Delete"
                  onClick={() => void handleDelete(site.id)}
                  className="p-1 rounded-md cursor-pointer text-[#dc2626]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
