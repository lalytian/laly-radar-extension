import React from 'react';
import { AlertTriangle, Bookmark, Check, Loader2, ShieldCheck, X } from 'lucide-react';
import type { BookmarksCopy } from './bookmarksCopy';
import type {
  BookmarkFolderMeta,
  BookmarkFormState,
  FolderDeleteConfirmState,
} from './types';

export interface BookmarkPermissionCardProps {
  copy: BookmarksCopy;
  grantBusy: boolean;
  permError: string;
  onGrant: () => void;
}

export const BookmarkPermissionCard: React.FC<BookmarkPermissionCardProps> = ({
  copy,
  grantBusy,
  permError,
  onGrant,
}) => (
  <div className="flex h-full flex-col justify-center p-4 overflow-y-auto radar-scroll">
    <div
      data-testid="bookmarks-permission-card"
      className="rounded-xl border p-4 space-y-3"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-start gap-2.5">
        <div
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
          style={{ background: 'var(--soft)', color: 'var(--accent)' }}
        >
          <ShieldCheck className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-[13px] font-bold leading-snug">{copy.permTitle}</h2>
          <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: 'var(--muted)' }}>
            {copy.permDesc}
          </p>
        </div>
      </div>

      <ul
        className="space-y-1.5 rounded-lg border p-2.5 text-[11px]"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
      >
        <li className="flex items-start gap-1.5">
          <Check className="mt-0.5 h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
          <span>{copy.permBulletTree}</span>
        </li>
        <li className="flex items-start gap-1.5">
          <Check className="mt-0.5 h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
          <span>{copy.permBulletFavicon}</span>
        </li>
        <li className="flex items-start gap-1.5">
          <Check className="mt-0.5 h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
          <span>{copy.permBulletLocal}</span>
        </li>
      </ul>

      {permError && (
        <div
          data-testid="bookmarks-permission-error"
          className="rounded-lg px-2.5 py-2 text-[11px] font-medium"
          style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
        >
          {permError}
        </div>
      )}

      <button
        type="button"
        data-testid="bookmarks-grant-btn"
        disabled={grantBusy}
        onClick={onGrant}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[12px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60"
        style={{ background: '#285a40', color: '#fffefa' }}
      >
        {grantBusy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Bookmark className="h-3.5 w-3.5" />
        )}
        <span>{grantBusy ? copy.permGranting : copy.permGrantBtn}</span>
      </button>
    </div>
  </div>
);

export interface BookmarkFormModalProps {
  copy: BookmarksCopy;
  formState: BookmarkFormState;
  formBusy: boolean;
  formError: string;
  creatableFolders: BookmarkFolderMeta[];
  onChange: (next: BookmarkFormState) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const BookmarkFormModal: React.FC<BookmarkFormModalProps> = ({
  copy,
  formState,
  formBusy,
  formError,
  creatableFolders,
  onChange,
  onClose,
  onSubmit,
}) => (
  <div
    role="dialog"
    aria-modal="true"
    data-testid="bookmark-form-dialog"
    onClick={() => {
      if (!formBusy) onClose();
    }}
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
  >
    <form
      onSubmit={onSubmit}
      onClick={(e) => e.stopPropagation()}
      className="w-full max-w-sm rounded-xl border p-3.5 space-y-3 shadow-xl"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold">
          {formState.mode === 'create-bookmark'
            ? copy.modalCreateBookmark
            : formState.mode === 'create-folder'
              ? copy.modalCreateFolder
              : formState.mode === 'edit-bookmark'
                ? copy.modalEditBookmark
                : copy.modalEditFolder}
        </h3>
        <button
          type="button"
          onClick={() => {
            if (!formBusy) onClose();
          }}
          aria-label={copy.btnCancel}
          className="inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
          style={{ color: 'var(--muted)' }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-2.5">
        <div>
          <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
            {copy.fieldTitle}
          </label>
          <input
            type="text"
            data-testid="bookmark-form-title"
            autoFocus
            value={formState.title}
            onChange={(e) => onChange({ ...formState, title: e.target.value })}
            placeholder={
              formState.mode === 'create-folder' || formState.mode === 'edit-folder'
                ? copy.fieldFolderPlaceholder
                : copy.fieldTitlePlaceholder
            }
            className="h-8 w-full rounded-md border px-2.5 text-[12px] outline-none"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
        </div>

        {(formState.mode === 'create-bookmark' || formState.mode === 'edit-bookmark') && (
          <div>
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
              {copy.fieldUrl}
            </label>
            <input
              type="text"
              data-testid="bookmark-form-url"
              value={formState.url}
              onChange={(e) => onChange({ ...formState, url: e.target.value })}
              placeholder={copy.fieldUrlPlaceholder}
              className="h-8 w-full rounded-md border px-2.5 text-[12px] outline-none"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
          </div>
        )}

        {(formState.mode === 'create-bookmark' || formState.mode === 'create-folder') && (
          <div>
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
              {copy.fieldParent}
            </label>
            <select
              data-testid="bookmark-form-parent"
              value={formState.parentId}
              onChange={(e) => onChange({ ...formState, parentId: e.target.value })}
              className="h-8 w-full rounded-md border px-2 text-[12px] outline-none"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              {creatableFolders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.pathLabel}
                </option>
              ))}
            </select>
          </div>
        )}

        {formError && (
          <div
            data-testid="bookmark-form-error"
            className="rounded-md px-2.5 py-1.5 text-[11px] font-medium"
            style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
          >
            {formError}
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          data-testid="bookmark-form-cancel"
          disabled={formBusy}
          onClick={onClose}
          className="rounded-md border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer hover:bg-[var(--soft)]"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          {copy.btnCancel}
        </button>
        <button
          type="submit"
          data-testid="bookmark-form-submit"
          disabled={formBusy}
          className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60"
          style={{ background: '#285a40', color: '#fffefa' }}
        >
          {formBusy && <Loader2 className="h-3 w-3 animate-spin" />}
          <span>{copy.btnSave}</span>
        </button>
      </div>
    </form>
  </div>
);

export interface BookmarkDeleteConfirmModalProps {
  copy: BookmarksCopy;
  deleteConfirm: FolderDeleteConfirmState;
  deleteBusy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export const BookmarkDeleteConfirmModal: React.FC<BookmarkDeleteConfirmModalProps> = ({
  copy,
  deleteConfirm,
  deleteBusy,
  onClose,
  onConfirm,
}) => (
  <div
    role="dialog"
    aria-modal="true"
    data-testid="bookmark-delete-confirm-dialog"
    onClick={() => {
      if (!deleteBusy) onClose();
    }}
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3"
  >
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-full max-w-sm rounded-xl border p-3.5 space-y-3 shadow-xl"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
    >
      <div className="flex items-start gap-2.5">
        <div
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
          style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
        >
          <AlertTriangle className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[13px] font-bold">{copy.confirmDeleteTitle}</h3>
          <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: 'var(--muted)' }}>
            {copy.confirmDeleteDesc(
              deleteConfirm.title,
              deleteConfirm.childCount,
              deleteConfirm.bookmarkCount
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          data-testid="bookmark-delete-cancel-btn"
          disabled={deleteBusy}
          onClick={onClose}
          className="rounded-md border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer hover:bg-[var(--soft)]"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          {copy.btnCancel}
        </button>
        <button
          type="button"
          data-testid="bookmark-delete-confirm-btn"
          disabled={deleteBusy}
          onClick={onConfirm}
          className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60"
          style={{ background: '#b91c1c', color: '#fffefa' }}
        >
          {deleteBusy && <Loader2 className="h-3 w-3 animate-spin" />}
          <span>{copy.confirmDeleteBtn}</span>
        </button>
      </div>
    </div>
  </div>
);
