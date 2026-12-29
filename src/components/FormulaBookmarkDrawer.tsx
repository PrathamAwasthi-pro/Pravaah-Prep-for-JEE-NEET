import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookmarkCheck,
  Check,
  Copy,
  Eye,
  EyeOff,
  Pin,
  PinOff,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { SUBJECT_COLORS, type Subject } from '../lib/curriculum';
import type { PinnedEquation } from '../lib/prepExtensionsStore';
import type { FormulaSheet } from '../lib/types';

type DrawerTab = 'equations' | 'sheets';

interface FormulaBookmarkDrawerProps {
  open: boolean;
  onClose: () => void;
  pinnedEquations: PinnedEquation[];
  bookmarkedSheets: FormulaSheet[];
  onUnpinEquation: (id: string) => void;
  onClearAllEquations: () => void;
  onToggleSheetBookmark: (sheetId: string, nextBookmarked: boolean) => Promise<void>;
  onJumpToSheet: (sheetId: string) => void;
}

export function FormulaBookmarkDrawer({
  open,
  onClose,
  pinnedEquations,
  bookmarkedSheets,
  onUnpinEquation,
  onClearAllEquations,
  onToggleSheetBookmark,
  onJumpToSheet,
}: FormulaBookmarkDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>('equations');
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<'All' | Subject>('All');
  const [recallMode, setRecallMode] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmingClear(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    setSubjectFilter('All');
    setSearchQuery('');
    setConfirmingClear(false);
  }, [activeTab]);

  const availableSubjects = useMemo(() => {
    const subjects = new Set<Subject>();
    if (activeTab === 'equations') {
      pinnedEquations.forEach((eq) => subjects.add(eq.subject));
    } else {
      bookmarkedSheets.forEach((s) => subjects.add(s.subject));
    }
    return Array.from(subjects);
  }, [activeTab, pinnedEquations, bookmarkedSheets]);

  const filteredEquations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pinnedEquations.filter((eq) => {
      if (subjectFilter !== 'All' && eq.subject !== subjectFilter) return false;
      if (!q) return true;
      return (
        eq.label.toLowerCase().includes(q) ||
        eq.formula.toLowerCase().includes(q) ||
        eq.note.toLowerCase().includes(q) ||
        eq.topic.toLowerCase().includes(q) ||
        eq.subject.toLowerCase().includes(q)
      );
    });
  }, [pinnedEquations, subjectFilter, searchQuery]);

  const filteredSheets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookmarkedSheets.filter((sheet) => {
      if (subjectFilter !== 'All' && sheet.subject !== subjectFilter) return false;
      if (!q) return true;
      return (
        sheet.topic.toLowerCase().includes(q) ||
        sheet.summary.toLowerCase().includes(q) ||
        sheet.subject.toLowerCase().includes(q) ||
        sheet.entries.some(
          (entry) =>
            entry.label.toLowerCase().includes(q) ||
            entry.formula.toLowerCase().includes(q)
        )
      );
    });
  }, [bookmarkedSheets, subjectFilter, searchQuery]);

  const handleCopy = async (id: string, formula: string) => {
    try {
      await navigator.clipboard.writeText(formula);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1500);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const toggleRecallMode = () => {
    setRecallMode((prev) => !prev);
    setRevealedIds({});
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Pinned formulas drawer">
      <div
        className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E2E8F0] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#EFF6FF] text-[#1D4ED8]">
                <Pin className="h-4 w-4" />
              </span>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Quick-Access Revision Drawer
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Pinned high-yield equations and saved sheets ready for rapid recall.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center border-b border-[#E2E8F0] px-5">
          <button
            type="button"
            onClick={() => setActiveTab('equations')}
            className={`relative mr-5 py-2.5 text-xs font-semibold transition-colors ${
              activeTab === 'equations'
                ? 'text-[#1D4ED8]'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Pinned Equations
            <span className="ml-1.5 font-mono text-[11px] tabular-nums">
              ({pinnedEquations.length})
            </span>
            {activeTab === 'equations' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#1D4ED8]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sheets')}
            className={`relative py-2.5 text-xs font-semibold transition-colors ${
              activeTab === 'sheets'
                ? 'text-[#1D4ED8]'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Saved Sheets
            <span className="ml-1.5 font-mono text-[11px] tabular-nums">
              ({bookmarkedSheets.length})
            </span>
            {activeTab === 'sheets' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#1D4ED8]" />
            )}
          </button>
        </div>

        {/* Controls */}
        <div className="space-y-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'equations'
                  ? 'Filter pinned equations...'
                  : 'Filter saved sheets...'
              }
              className="w-full rounded-md border border-[#E2E8F0] bg-white py-1.5 pl-8 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value as 'All' | Subject)}
              className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A]"
            >
              <option value="All">All subjects</option>
              {availableSubjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            {activeTab === 'equations' && pinnedEquations.length > 0 && (
              <button
                type="button"
                onClick={toggleRecallMode}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  recallMode
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F1F5F9]'
                }`}
                title="Blur formulas to test your memory before revealing"
              >
                {recallMode ? (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    Show all
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    Flash recall
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {activeTab === 'equations' ? (
            pinnedEquations.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#F1F5F9] text-[#64748B]">
                  <Pin className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-[#0F172A]">
                  No pinned equations yet
                </p>
                <p className="mt-1 max-w-xs text-xs text-[#64748B]">
                  Click the pin icon next to any equation in a formula sheet to keep it here for instant pre-exam revision.
                </p>
              </div>
            ) : filteredEquations.length === 0 ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-8 text-center text-xs text-[#64748B]">
                No pinned equations match your filter.
              </div>
            ) : (
              <div className="space-y-3">
                {recallMode && (
                  <p className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-[11px] font-medium text-[#1D4ED8]">
                    Recall mode active — tap any blurred formula to check your answer.
                  </p>
                )}

                {filteredEquations.map((eq) => {
                  const isHidden = recallMode && !revealedIds[eq.id];
                  const isCopied = copiedId === eq.id;

                  return (
                    <div
                      key={eq.id}
                      className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 transition-colors hover:border-[#CBD5E1]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: SUBJECT_COLORS[eq.subject] }}
                            />
                            <span className="truncate">
                              {eq.subject} · {eq.topic}
                            </span>
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-[#334155]">
                            {eq.label}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => handleCopy(eq.id, eq.formula)}
                            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors"
                            title={isCopied ? 'Copied!' : 'Copy formula'}
                            aria-label="Copy formula"
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5 text-[#15803D]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onJumpToSheet(eq.sheetId)}
                            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#1D4ED8] transition-colors"
                            title="Jump to source sheet"
                            aria-label="Jump to source sheet"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onUnpinEquation(eq.id)}
                            className="rounded p-1 text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626] transition-colors"
                            title="Unpin equation"
                            aria-label="Unpin equation"
                          >
                            <PinOff className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {recallMode ? (
                        <button
                          type="button"
                          onClick={() => toggleReveal(eq.id)}
                          className={`mt-2 w-full rounded-md border px-2.5 py-2 text-left transition-colors ${
                            isHidden
                              ? 'border-dashed border-[#CBD5E1] bg-[#F8FAFC]'
                              : 'border-[#E2E8F0] bg-[#F8FAFC]'
                          }`}
                        >
                          <span
                            className={`block font-mono text-sm font-semibold text-[#0F172A] break-words transition-all ${
                              isHidden ? 'blur-sm select-none' : ''
                            }`}
                          >
                            {eq.formula}
                          </span>
                          {isHidden && (
                            <span className="mt-1 block text-[10px] font-medium text-[#1D4ED8]">
                              Tap to reveal
                            </span>
                          )}
                        </button>
                      ) : (
                        <p className="mt-2 rounded-md bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-sm font-semibold text-[#0F172A] break-words">
                          {eq.formula}
                        </p>
                      )}

                      {(!recallMode || !isHidden) && eq.note && (
                        <p className="mt-2 text-xs text-[#64748B]">{eq.note}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : bookmarkedSheets.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-4 text-center">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#F1F5F9] text-[#64748B]">
                <BookmarkCheck className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-semibold text-[#0F172A]">
                No bookmarked sheets yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#64748B]">
                Click the bookmark icon on any formula sheet card to save full chapters for quick access.
              </p>
            </div>
          ) : filteredSheets.length === 0 ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-8 text-center text-xs text-[#64748B]">
              No bookmarked sheets match your filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSheets.map((sheet) => (
                <div
                  key={sheet.id}
                  className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 transition-colors hover:border-[#CBD5E1]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: SUBJECT_COLORS[sheet.subject] }}
                        />
                        {sheet.subject} · {sheet.exam} · {sheet.entries.length} equations
                      </p>
                      <h3 className="mt-0.5 font-display text-sm font-semibold text-[#0F172A]">
                        {sheet.topic}
                      </h3>
                      <p className="mt-1 text-xs text-[#64748B] line-clamp-2">
                        {sheet.summary}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5">
                    <button
                      type="button"
                      onClick={() => onJumpToSheet(sheet.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                    >
                      Open sheet
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSheetBookmark(sheet.id, false)}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626] transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3">
          {activeTab === 'equations' && pinnedEquations.length > 0 ? (
            confirmingClear ? (
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#991B1B]">
                  Clear all {pinnedEquations.length} pinned equations?
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(false)}
                    className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllEquations();
                      setConfirmingClear(false);
                    }}
                    className="rounded-md bg-[#DC2626] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#B91C1C]"
                  >
                    Clear
                  </button>
                </div>
              </div>
            ) : (
              <>
                <span className="text-xs text-[#64748B]">
                  Saved offline for instant recall
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmingClear(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear all
                </button>
              </>
            )
          ) : (
            <span className="text-xs text-[#64748B]">
              Press <kbd className="rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-mono text-[10px]">Esc</kbd> to close
            </span>
          )}
        </div>
      </aside>
    </div>
  );
}
