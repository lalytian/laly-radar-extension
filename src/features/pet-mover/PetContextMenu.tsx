import React, { useEffect } from 'react';
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/react';
import { motion } from 'motion/react';
import {
  Ban,
  Bell,
  Cookie,
  EyeOff,
  Glasses,
  Headphones,
  Pause,
  Play,
  Ribbon,
  Truck,
  Volume2,
  VolumeX,
  WandSparkles,
} from 'lucide-react';
import type { Lang } from '../../types/radar';
import {
  PET_ACCESSORIES,
  PET_ACCESSORY_META,
  PET_THEMES,
  type PetAccessoryId,
  type PetPrefs,
  type PetThemeId,
} from './types';

interface PetContextMenuProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  lang: Lang;
  prefs: PetPrefs;
  deliveredCount: number;
  onClose: () => void;
  onTestHaul: () => void;
  onTestNotice: () => void;
  onFeedSnack: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onSelectTheme: (theme: PetThemeId) => void;
  onSelectAccessory: (accessory: PetAccessoryId) => void;
  onHidePet: () => void;
}

const THEME_ORDER: PetThemeId[] = ['moss', 'soda', 'peach', 'berry'];

const ACCESSORY_ICONS: Record<PetAccessoryId, React.ComponentType<{ className?: string }>> = {
  none: Ban,
  'magic-hat': WandSparkles,
  sunglasses: Glasses,
  bow: Ribbon,
  headphones: Headphones,
};

export const PetContextMenu: React.FC<PetContextMenuProps> = ({
  open,
  anchorEl,
  lang,
  prefs,
  deliveredCount,
  onClose,
  onTestHaul,
  onTestNotice,
  onFeedSnack,
  onTogglePause,
  onToggleMute,
  onSelectTheme,
  onSelectAccessory,
  onHidePet,
}) => {
  const { refs, floatingStyles } = useFloating({
    open,
    elements: {
      reference: anchorEl,
    },
    placement: 'top',
    whileElementsMounted: autoUpdate,
    middleware: [offset(10), flip({ padding: 8 }), shift({ padding: 8 })],
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      const floatingEl = refs.floating.current;
      if (floatingEl && target && floatingEl.contains(target)) return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, refs.floating]);

  if (!open || !anchorEl) return null;

  const btnClass =
    'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11.5px] font-medium cursor-pointer transition-colors hover:opacity-85';

  return (
    <div
      ref={refs.setFloating}
      style={{ ...floatingStyles, pointerEvents: 'auto', zIndex: 9995 }}
      data-testid="pet-context-menu"
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 460, damping: 28 }}
        className="w-52 rounded-xl border p-1.5 shadow-lg"
        style={{
          background: 'var(--paper)',
          borderColor: 'var(--line)',
          color: 'var(--ink)',
        }}
      >
        <div
          className="mb-1 flex items-center justify-between border-b px-2 py-1 text-[10.5px]"
          style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          <span className="font-semibold" style={{ color: 'var(--ink)' }}>
            {lang === 'zh' ? '史莱姆搬运工' : 'Slime Mover'}
          </span>
          <span className="tabular-nums">
            {lang === 'zh' ? `已送 ${deliveredCount}` : `Done ${deliveredCount}`}
          </span>
        </div>

        <button
          type="button"
          data-testid="pet-menu-test-haul"
          onClick={() => {
            onTestHaul();
            onClose();
          }}
          className={btnClass}
          style={{ background: 'var(--soft)', color: 'var(--accent)' }}
        >
          <Truck className="h-3.5 w-3.5 shrink-0" />
          <span>{lang === 'zh' ? '立即搬一趟测试' : 'Run Test Haul'}</span>
        </button>

        <button
          type="button"
          data-testid="pet-menu-test-notice"
          onClick={() => {
            onTestNotice();
            onClose();
          }}
          className={btnClass}
        >
          <Bell className="h-3.5 w-3.5 shrink-0" />
          <span>{lang === 'zh' ? '模拟消息气泡' : 'Test Notice Bubble'}</span>
        </button>

        <button
          type="button"
          data-testid="pet-menu-feed"
          onClick={() => {
            onFeedSnack();
            onClose();
          }}
          className={btnClass}
        >
          <Cookie className="h-3.5 w-3.5 shrink-0" />
          <span>{lang === 'zh' ? '喂零食' : 'Feed Snack'}</span>
        </button>

        <button
          type="button"
          data-testid="pet-menu-pause"
          onClick={onTogglePause}
          className={btnClass}
        >
          {prefs.paused ? (
            <Play className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Pause className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>
            {prefs.paused
              ? lang === 'zh'
                ? '恢复自动巡逻'
                : 'Resume Patrol'
              : lang === 'zh'
                ? '暂停巡逻'
                : 'Pause Patrol'}
          </span>
        </button>

        <button
          type="button"
          data-testid="pet-menu-mute"
          onClick={onToggleMute}
          className={btnClass}
        >
          {prefs.muted ? (
            <VolumeX className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>
            {prefs.muted
              ? lang === 'zh'
                ? '已静音（点击开启）'
                : 'Muted (Enable)'
              : lang === 'zh'
                ? '静音模式'
                : 'Mute Sound'}
          </span>
        </button>

        <div
          className="mt-1 flex items-center justify-between border-t px-2 py-1.5"
          style={{ borderColor: 'var(--line)' }}
        >
          <span className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
            {lang === 'zh' ? '史莱姆配色' : 'Color'}
          </span>
          <div className="flex items-center gap-1.5">
            {THEME_ORDER.map((id) => {
              const p = PET_THEMES[id];
              const active = prefs.theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`pet-theme-${id}`}
                  title={lang === 'zh' ? p.labelZh : p.labelEn}
                  aria-label={lang === 'zh' ? p.labelZh : p.labelEn}
                  onClick={() => onSelectTheme(id)}
                  className="h-4 w-4 rounded-full cursor-pointer transition-transform"
                  style={{
                    background: `linear-gradient(180deg, ${p.bodyTop}, ${p.bodyBottom})`,
                    border: active ? '2px solid var(--ink)' : '1px solid var(--line)',
                    transform: active ? 'scale(1.15)' : 'scale(1)',
                  }}
                />
              );
            })}
          </div>
        </div>

        <div
          className="mb-1 flex items-center justify-between border-y px-2 py-1.5"
          style={{ borderColor: 'var(--line)' }}
        >
          <span className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
            {lang === 'zh' ? '配饰' : 'Gear'}
          </span>
          <div className="flex items-center gap-1">
            {PET_ACCESSORIES.map((id) => {
              const meta = PET_ACCESSORY_META[id];
              const Icon = ACCESSORY_ICONS[id];
              const active = prefs.accessory === id;
              const label = lang === 'zh' ? meta.labelZh : meta.labelEn;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`pet-accessory-${id}`}
                  aria-pressed={active}
                  title={label}
                  aria-label={label}
                  onClick={() => onSelectAccessory(id)}
                  className="flex h-6 w-6 items-center justify-center rounded-md cursor-pointer transition-colors"
                  style={{
                    background: active ? 'var(--soft)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--muted)',
                    border: active ? '1px solid var(--accent)' : '1px solid transparent',
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          data-testid="pet-menu-hide"
          onClick={() => {
            onHidePet();
            onClose();
          }}
          className={btnClass}
          style={{ color: 'var(--muted)' }}
        >
          <EyeOff className="h-3.5 w-3.5 shrink-0" />
          <span>{lang === 'zh' ? '关闭宠物（省内存）' : 'Close Pet (Save RAM)'}</span>
        </button>
      </motion.div>
    </div>
  );
};
