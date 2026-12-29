import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Moon, NotebookText, Search, Sun, Timer, Zap } from 'lucide-react';
import { ALL_CHAPTER_NOTES } from '../lib/chapterNotes';
import type { Subject } from '../lib/curriculum';
import type { AppView } from '../lib/types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  views: Array<{ id: AppView; label: string }>;
  onNavigate: (view: AppView) => void;
  onOpenNote: (subject: Subject, topic: string) => void;
  onToggleTimer: () => void;
  timerRunning: boolean;
  onExportIcs: () => void;
  onEnableNotifications: () => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Quick Actions' | 'Views' | 'Chapter Notes (115)';
  label: string;
  subtitle?: string;
  icon: 'action' | 'view' | 'note' | 'calendar' | 'timer' | 'theme';
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
  views,
  onNavigate,
  onOpenNote,
  onToggleTimer,
  timerRunning,
  onExportIcs,
  onEnableNotifications,
  isDark = false,
  onToggleTheme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const actions: PaletteItem[] = [
      {
        id: 'act-timer',
        group: 'Quick Actions',
        label: timerRunning ? 'Pause Pomodoro Focus Timer' : 'Start Pomodoro Focus Timer',
        subtitle: 'Toggle persistent toolbar timer & ambient audio',
        icon: 'timer',
        onSelect: onToggleTimer,
      },
      {
        id: 'act-ics',
        group: 'Quick Actions',
        label: 'Export Study Schedule (.ics)',
        subtitle: 'Download tasks + 1-3-7-21 due note revisions',
        icon: 'calendar',
        onSelect: onExportIcs,
      },
      {
        id: 'act-notify',
        group: 'Quick Actions',
        label: 'Toggle Pomodoro Browser Alerts',
        subtitle: 'Native notification when focus or break ends',
        icon: 'action',
        onSelect: onEnableNotifications,
      },
      ...(onToggleTheme
        ? [
            {
              id: 'act-theme',
              group: 'Quick Actions' as const,
              label: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
              subtitle: isDark ? 'Bright daylight reading theme' : 'Low-glare theme for late-night study',
              icon: 'theme' as const,
              onSelect: onToggleTheme,
            },
          ]
        : []),
    ];

    const viewItems: PaletteItem[] = views.map((v) => ({
      id: `view-${v.id}`,
      group: 'Views',
      label: v.label,
      subtitle: 'Go to study workspace view',
      icon: 'view',
      onSelect: () => onNavigate(v.id),
    }));

    const noteItems: PaletteItem[] = ALL_CHAPTER_NOTES.map((n) => ({
      id: `note-${n.subject}-${n.topic}`,
      group: 'Chapter Notes (115)',
      label: n.topic,
      subtitle: `${n.exam === 'Both' ? 'JEE & NEET' : n.exam} · ${n.subject}`,
      icon: 'note',
      onSelect: () => onOpenNote(n.subject, n.topic),
    }));

    return [...actions, ...viewItems, ...noteItems];
  }, [views, onNavigate, onOpenNote, onToggleTimer, timerRunning, onExportIcs, onEnableNotifications, isDark, onToggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allItems.slice(0, 18);
    }
    return allItems
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && filtered[activeIdx]) {
        e.preventDefault();
        filtered[activeIdx].onSelect();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, activeIdx, onClose]);

  if (!open) return null;

  const renderIcon = (icon: PaletteItem['icon']) => {
    if (icon === 'timer') return <Timer className="w-4 h-4 text-[#1D4ED8] shrink-0" />;
    if (icon === 'calendar') return <Calendar className="w-4 h-4 text-[#0F766E] shrink-0" />;
    if (icon === 'theme') {
      return isDark ? (
        <Sun className="w-4 h-4 text-[#FBBF24] shrink-0" />
      ) : (
        <Moon className="w-4 h-4 text-[#64748B] shrink-0" />
      );
    }
    if (icon === 'note') return <NotebookText className="w-4 h-4 text-[#64748B] shrink-0" />;
    return <Zap className="w-4 h-4 text-[#64748B] shrink-0" />;
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[12vh] bg-black/40 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Global Command Palette"
        className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#E2E8F0]">
          <Search className="w-4 h-4 text-[#64748B] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any view, 115 chapter notes, or quick action..."
            className="flex-1 text-sm text-[#0F172A] placeholder:text-[#94A3B8] outline-none bg-transparent"
          />
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono text-[#64748B] bg-[#F1F5F9] border border-[#E2E8F0] rounded">
            Esc
          </kbd>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <p className="text-xs text-[#64748B] text-center py-8">No matching views, chapters, or actions.</p>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  item.onSelect();
                  onClose();
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                  idx === activeIdx ? 'bg-[#EFF6FF] text-[#1D4ED8]' : 'hover:bg-[#F8FAFC] text-[#0F172A]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {renderIcon(item.icon)}
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{item.label}</p>
                    {item.subtitle && (
                      <p className="text-[11px] text-[#64748B] truncate">{item.subtitle}</p>
                    )}
                  </div>
                </div>
                <span className="text-[10px] font-medium text-[#94A3B8] shrink-0 whitespace-nowrap">
                  {item.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
