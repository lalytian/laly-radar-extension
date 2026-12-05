import React from 'react';
import { GitBranch, Search } from 'lucide-react';
import { getSearchEngines } from '../../adapters/githubSearch';
import { t } from '../../lib/i18n';
import type { Lang, SearchEngineId } from '../../types/radar';

interface HeaderSearchFormProps {
  lang: Lang;
  mainQuery: string;
  onMainQueryChange: (val: string) => void;
  searchEngine: SearchEngineId;
  onSearchEngineChange: (engine: SearchEngineId) => void;
  onMainSubmit: (e: React.FormEvent) => void;
  githubQuery: string;
  onGithubQueryChange: (val: string) => void;
  onGithubSubmit: (e: React.FormEvent) => void;
}

export const HeaderSearchForm: React.FC<HeaderSearchFormProps> = ({
  lang,
  mainQuery,
  onMainQueryChange,
  searchEngine,
  onSearchEngineChange,
  onMainSubmit,
  githubQuery,
  onGithubQueryChange,
  onGithubSubmit,
}) => {
  const engines = getSearchEngines(lang);
  const mainPlaceholder =
    searchEngine === 'pool'
      ? t(lang, 'mainSearchPlaceholderPool')
      : searchEngine === 'penetrate'
        ? t(lang, 'mainSearchPlaceholderPenetrate')
        : t(lang, 'mainSearchPlaceholderExt');

  return (
    <>
      <form
        data-testid="search-main-form"
        onSubmit={onMainSubmit}
        className="mb-1.5 flex items-center gap-1"
      >
        <div className="relative flex-1 min-w-0">
          <Search
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: 'var(--muted)' }}
          />
          <input
            type="text"
            value={mainQuery}
            onChange={(e) => onMainQueryChange(e.target.value)}
            placeholder={mainPlaceholder}
            className="h-7 w-full rounded-md border pl-7 pr-2 text-[12px] outline-none focus:ring-1"
            style={{
              background: 'var(--bg)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          />
        </div>
        <select
          value={searchEngine}
          onChange={(e) => onSearchEngineChange(e.target.value as SearchEngineId)}
          aria-label={t(lang, 'searchEngineAria')}
          className="h-7 shrink-0 rounded-md border px-1.5 text-[11.5px] font-medium outline-none cursor-pointer"
          style={{
            background: 'var(--bg)',
            borderColor: 'var(--line)',
            color: 'var(--ink)',
          }}
        >
          {engines.map((eng) => (
            <option key={eng.id} value={eng.id}>
              {eng.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="h-7 shrink-0 rounded-md px-2.5 text-[11.5px] font-semibold cursor-pointer"
          style={{ background: '#285a40', color: '#fffefa' }}
        >
          {t(lang, 'searchBtn')}
        </button>
      </form>

      <form
        data-testid="search-github-form"
        onSubmit={onGithubSubmit}
        className="flex items-center gap-1"
      >
        <div className="relative flex-1 min-w-0">
          <GitBranch
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: 'var(--muted)' }}
          />
          <input
            type="text"
            value={githubQuery}
            onChange={(e) => onGithubQueryChange(e.target.value)}
            placeholder={t(lang, 'githubSearchPlaceholder')}
            className="h-7 w-full rounded-md border pl-7 pr-2 text-[12px] outline-none focus:ring-1"
            style={{
              background: 'var(--bg)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          />
        </div>
        <button
          type="submit"
          className="h-7 shrink-0 rounded-md border px-2.5 text-[11.5px] font-semibold cursor-pointer"
          style={{
            background: 'var(--soft)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
        >
          {t(lang, 'githubSearchBtn')}
        </button>
      </form>
    </>
  );
};
