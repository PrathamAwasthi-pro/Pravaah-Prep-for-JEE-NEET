import { toLocalDateKey } from './curriculum';
import { getDueNoteRevisions } from './prepExtensionsStore';
import type { StudyTask } from './types';

function escapeIcs(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/[,;]/g, '\\$&').replace(/\r?\n/g, '\\n');
}

export function exportStudyScheduleIcs(tasks: StudyTask[], uid: string): { exportedCount: number } {
  const today = toLocalDateKey();
  const pending = tasks.filter((t) => t.status === 'pending');
  const dueRevisions = getDueNoteRevisions(uid, today);

  if (pending.length === 0 && dueRevisions.length === 0) {
    return { exportedCount: 0 };
  }

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pravaah Prep//Study Planner//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Pravaah Prep Schedule',
  ];

  pending.forEach((t, idx) => {
    const compactDate = t.plannedDate.replace(/-/g, '');
    const startHour = 9 + (idx % 8);
    const endTotalMins = startHour * 60 + Math.max(15, t.durationMinutes);
    const endH = Math.min(23, Math.floor(endTotalMins / 60));
    const endM = endTotalMins % 60;
    lines.push(
      'BEGIN:VEVENT',
      `UID:task-${t.id}@pravaahprep.local`,
      `DTSTART:${compactDate}T${String(startHour).padStart(2, '0')}0000`,
      `DTEND:${compactDate}T${String(endH).padStart(2, '0')}${String(endM).padStart(2, '0')}00`,
      `SUMMARY:${escapeIcs(`[${t.exam}] ${t.title}`)}`,
      `DESCRIPTION:${escapeIcs(`${t.subject} — ${t.topic}${t.notes ? ` | ${t.notes}` : ''}`)}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT15M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcs(`Study block: ${t.title}`)}`,
      'END:VALARM',
      'END:VEVENT'
    );
  });

  dueRevisions.forEach((rev, idx) => {
    const dateKey = (rev.nextReviewAt || today).replace(/-/g, '');
    const startHour = 18 + (idx % 3);
    const startMin = (idx % 2) * 30;
    const endTotal = startHour * 60 + startMin + 20;
    lines.push(
      'BEGIN:VEVENT',
      `UID:rev-${rev.noteId}-${dateKey}@pravaahprep.local`,
      `DTSTART:${dateKey}T${String(startHour).padStart(2, '0')}${String(startMin).padStart(2, '0')}00`,
      `DTEND:${dateKey}T${String(Math.min(23, Math.floor(endTotal / 60))).padStart(2, '0')}${String(endTotal % 60).padStart(2, '0')}00`,
      `SUMMARY:${escapeIcs(`[1-3-7-21 Review] ${rev.noteId}`)}`,
      `DESCRIPTION:${escapeIcs('Spaced-repetition chapter note revision due in Pravaah Prep.')}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT10M',
      'ACTION:DISPLAY',
      'DESCRIPTION:Chapter note revision due',
      'END:VALARM',
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pravaah-prep-schedule-${today}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return { exportedCount: pending.length + dueRevisions.length };
}
