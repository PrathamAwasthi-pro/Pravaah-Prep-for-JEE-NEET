import { useEffect, useState } from 'react';
import { Copy, Check, LogOut, Pause, Play, Plus, Send, Users } from 'lucide-react';
import { ALL_SUBJECTS, type ExamTrack, type Subject } from '../lib/curriculum';
import {
  createStudyGroupRoom,
  fetchGroupDetails,
  joinStudyGroupByCode,
  leaveStudyGroup,
  postGroupNote,
} from '../lib/workspaceExtensions';
import type { GroupMember, GroupMembership, GroupNote, StudyGroup } from '../lib/types';

interface StudyGroupsViewProps {
  uid: string;
  examTrack: ExamTrack;
  displayLabel: string;
  weeklyHours: number;
  quizAccuracy: number;
  memberships: GroupMembership[];
  onMembershipsChanged: () => Promise<void>;
}

export function StudyGroupsView({
  uid,
  examTrack,
  displayLabel,
  weeklyHours,
  quizAccuracy,
  memberships,
  onMembershipsChanged,
}: StudyGroupsViewProps) {
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(
    memberships[0]?.groupId ?? null
  );
  const [group, setGroup] = useState<StudyGroup | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [notes, setNotes] = useState<GroupNote[]>([]);
  const [loadingGroup, setLoadingGroup] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupTrack, setGroupTrack] = useState<ExamTrack>(examTrack);
  const [weeklyGoalHours, setWeeklyGoalHours] = useState(35);
  const [challengePrompt, setChallengePrompt] = useState('Finish 25 high-weightage PYQs this week');

  const [joinCode, setJoinCode] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [noteSubject, setNoteSubject] = useState<Subject>(examTrack === 'UPSC' ? 'Polity' : 'Physics');
  const [noteText, setNoteText] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Silent group focus room timer
  const [focusPresetMin, setFocusPresetMin] = useState<25 | 50>(50);
  const [focusLeftSec, setFocusLeftSec] = useState<number>(50 * 60);
  const [focusRunning, setFocusRunning] = useState(false);

  useEffect(() => {
    if (!focusRunning) return;
    const id = window.setInterval(() => {
      setFocusLeftSec((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusRunning]);

  useEffect(() => {
    if (!selectedGroupId && memberships.length > 0) {
      setSelectedGroupId(memberships[0].groupId);
    } else if (
      selectedGroupId &&
      memberships.length > 0 &&
      !memberships.some((m) => m.groupId === selectedGroupId)
    ) {
      setSelectedGroupId(memberships[0].groupId);
    } else if (memberships.length === 0) {
      setSelectedGroupId(null);
      setGroup(null);
      setMembers([]);
      setNotes([]);
    }
  }, [memberships, selectedGroupId]);

  const loadSelectedGroup = async (gid: string) => {
    setLoadingGroup(true);
    setErrorMessage(null);
    try {
      const details = await fetchGroupDetails(gid);
      setGroup(details.group);
      setMembers(details.members);
      setNotes(details.notes);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load group details.');
    } finally {
      setLoadingGroup(false);
    }
  };

  useEffect(() => {
    if (selectedGroupId) {
      void loadSelectedGroup(selectedGroupId);
    }
  }, [selectedGroupId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const membership = await createStudyGroupRoom(uid, {
        name: groupName,
        examTrack: groupTrack,
        weeklyGoalHours,
        challengePrompt,
        displayLabel,
        weeklyHours,
        quizAccuracy,
      });
      await onMembershipsChanged();
      setSelectedGroupId(membership.groupId);
      setGroupName('');
      setShowCreate(false);
      setStatusMessage(`Group created! Share invite code ${membership.inviteCode} with your peers.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not create study group.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.trim().length !== 6) {
      setErrorMessage('Enter a valid 6-character invite code.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const membership = await joinStudyGroupByCode(
        uid,
        joinCode,
        displayLabel,
        weeklyHours,
        quizAccuracy
      );
      if (!membership) {
        setErrorMessage('No study group matched that invite code.');
      } else {
        await onMembershipsChanged();
        setSelectedGroupId(membership.groupId);
        setJoinCode('');
        setStatusMessage(`Joined ${membership.groupName}.`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not join group.');
    } finally {
      setBusy(false);
    }
  };

  const handlePostNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroupId || !noteText.trim()) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      await postGroupNote(selectedGroupId, uid, displayLabel, noteSubject, noteText);
      setNoteText('');
      await loadSelectedGroup(selectedGroupId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not post note.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!selectedGroupId) return;
    setBusy(true);
    try {
      await leaveStudyGroup(uid, selectedGroupId);
      await onMembershipsChanged();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not leave group.');
    } finally {
      setBusy(false);
    }
  };

  const copyInviteCode = (code: string) => {
    void navigator.clipboard.writeText(code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
        <form onSubmit={handleJoin} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            maxLength={6}
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            placeholder="6-char invite code"
            className="w-44 rounded-md border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-sm uppercase tracking-widest text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy}
            className="whitespace-nowrap shrink-0 rounded-md border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-60"
          >
            Join group
          </button>
          <span className="text-xs text-[#64748B] ml-1">
            Joining as <span className="font-medium text-[#0F172A]">{displayLabel}</span>
          </span>
        </form>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF]"
        >
          <Plus className="h-4 w-4" />
          Create study group
        </button>
      </div>

      {statusMessage && (
        <div className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs font-medium text-[#166534]">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#991B1B]">
          {errorMessage}
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreate} className="border border-[#E2E8F0] bg-white rounded-lg p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">New private study group</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              maxLength={80}
              placeholder="Group name (e.g. Kota Physics Squad)"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A]"
            />
            <select
              value={groupTrack}
              onChange={(e) => setGroupTrack(e.target.value as ExamTrack)}
              className="rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
            >
              <option value="JEE">JEE</option>
              <option value="NEET">NEET</option>
              <option value="UPSC">UPSC</option>
              <option value="Both">All exams</option>
            </select>
            <input
              type="number"
              min={1}
              max={100}
              value={weeklyGoalHours}
              onChange={(e) => setWeeklyGoalHours(Math.max(1, Math.min(100, Number(e.target.value) || 35)))}
              placeholder="Weekly goal hours"
              className="rounded-md border border-[#E2E8F0] px-3 py-2 font-mono text-sm text-[#0F172A]"
            />
          </div>
          <input
            type="text"
            maxLength={200}
            value={challengePrompt}
            onChange={(e) => setChallengePrompt(e.target.value)}
            placeholder="Weekly challenge goal"
            className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-md border border-[#E2E8F0] px-3.5 py-1.5 text-xs font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-[#1D4ED8] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
            >
              Create room
            </button>
          </div>
        </form>
      )}

      {memberships.length === 0 ? (
        <div className="border border-[#E2E8F0] bg-white rounded-lg px-6 py-12 text-center space-y-2">
          <Users className="h-6 w-6 text-[#64748B] mx-auto" />
          <p className="font-display text-base font-semibold text-[#0F172A]">No study groups joined yet</p>
          <p className="text-sm text-[#64748B]">
            Create a private room to generate a 6-character invite code, or join a friend’s group above.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <aside className="border border-[#E2E8F0] bg-white rounded-lg overflow-hidden h-fit">
            <div className="border-b border-[#E2E8F0] px-4 py-2.5 text-xs font-semibold text-[#64748B]">
              Your groups ({memberships.length})
            </div>
            <div className="divide-y divide-[#E2E8F0]">
              {memberships.map((m) => {
                const active = m.groupId === selectedGroupId;
                return (
                  <button
                    key={m.groupId}
                    type="button"
                    onClick={() => setSelectedGroupId(m.groupId)}
                    className={`w-full text-left px-4 py-3 transition-colors ${
                      active ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <p className={`text-sm font-medium truncate ${active ? 'text-[#1D4ED8]' : 'text-[#0F172A]'}`}>
                      {m.groupName}
                    </p>
                    <p className="font-mono text-[11px] text-[#64748B] mt-0.5">Code: {m.inviteCode}</p>
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="space-y-5">
            {loadingGroup || !group ? (
              <div className="border border-[#E2E8F0] bg-white rounded-lg p-8 text-sm text-[#64748B]">
                Loading group room...
              </div>
            ) : (
              <>
                <div className="border border-[#E2E8F0] bg-white rounded-lg p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#64748B]">
                        {group.examTrack} · Weekly goal {group.weeklyGoalHours}h
                      </p>
                      <h3 className="font-display text-lg font-semibold text-[#0F172A] mt-0.5">
                        {group.name}
                      </h3>
                      {group.challengePrompt && (
                        <p className="text-sm text-[#475569] mt-1">{group.challengePrompt}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyInviteCode(group.inviteCode)}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#E2E8F0] px-3 py-1.5 font-mono text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                      >
                        {copiedCode ? (
                          <Check className="h-3.5 w-3.5 text-[#15803D]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {group.inviteCode}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleLeave}
                        className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2]"
                      >
                        <LogOut className="h-3.5 w-3.5" /> Leave
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-3">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-medium text-[#64748B]">Silent focus room:</span>
                      <span className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                        {String(Math.floor(focusLeftSec / 60)).padStart(2, '0')}:
                        {String(focusLeftSec % 60).padStart(2, '0')}
                      </span>
                      <div className="flex items-center gap-1">
                        {([25, 50] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              setFocusRunning(false);
                              setFocusPresetMin(m);
                              setFocusLeftSec(m * 60);
                            }}
                            className={`px-2 py-0.5 rounded border font-mono text-[11px] ${
                              focusPresetMin === m
                                ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                                : 'border-[#E2E8F0] text-[#475569]'
                            }`}
                          >
                            {m}m
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFocusRunning((r) => !r)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#1D4ED8] px-3 py-1 text-xs font-medium text-white hover:bg-[#1E40AF]"
                      >
                        {focusRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                        {focusRunning ? 'Pause' : 'Start focus'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          if (!selectedGroupId) return;
                          await postGroupNote(
                            selectedGroupId,
                            uid,
                            displayLabel,
                            noteSubject,
                            `Started a ${focusPresetMin}-min silent deep-work block.`
                          );
                          await loadSelectedGroup(selectedGroupId);
                        }}
                        className="rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
                      >
                        Check in
                      </button>
                    </div>
                  </div>
                </div>

                <section className="border border-[#E2E8F0] bg-white rounded-lg overflow-hidden">
                  <div className="border-b border-[#E2E8F0] px-5 py-3 text-sm font-semibold text-[#0F172A]">
                    Member challenge standings ({members.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                        <tr>
                          <th className="px-5 py-2.5">Member</th>
                          <th className="px-4 py-2.5 text-right">Weekly hours</th>
                          <th className="px-4 py-2.5 text-right">Goal progress</th>
                          <th className="px-5 py-2.5 text-right">Quiz accuracy</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {members.map((m) => {
                          const pct = Math.min(100, Math.round((m.weeklyHours / Math.max(1, group.weeklyGoalHours)) * 100));
                          return (
                            <tr key={m.uid}>
                              <td className="px-5 py-3 font-medium text-[#0F172A]">
                                {m.displayLabel} {m.uid === uid && <span className="text-xs text-[#64748B]">(You)</span>}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0F172A]">
                                {m.weeklyHours.toFixed(1)}h
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#475569]">
                                {pct}%
                              </td>
                              <td className="px-5 py-3 text-right font-mono tabular-nums text-[#0F172A]">
                                {m.quizAccuracy.toFixed(0)}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="border border-[#E2E8F0] bg-white rounded-lg p-5 space-y-4">
                  <h4 className="font-display text-sm font-semibold text-[#0F172A]">
                    Shared doubt & progress board
                  </h4>
                  <form onSubmit={handlePostNote} className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={noteSubject}
                      onChange={(e) => setNoteSubject(e.target.value as Subject)}
                      className="rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#0F172A]"
                    >
                      {ALL_SUBJECTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      maxLength={600}
                      placeholder="Share a quick doubt, PYQ shortcut, or daily check-in..."
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      className="flex-1 rounded-md border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || !noteText.trim()}
                      className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F172A] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E293B] disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" /> Post
                    </button>
                  </form>

                  {notes.length === 0 ? (
                    <p className="text-xs text-[#64748B]">No notes yet. Post the first update for your group.</p>
                  ) : (
                    <div className="divide-y divide-[#E2E8F0]">
                      {notes.map((n) => (
                        <div key={n.id} className="py-3 space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#0F172A]">{n.authorLabel}</span>
                            <span className="text-[#64748B]">{n.subject}</span>
                          </div>
                          <p className="text-sm text-[#334155] leading-relaxed">{n.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
