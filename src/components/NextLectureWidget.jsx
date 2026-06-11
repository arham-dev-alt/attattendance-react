import React, { useEffect, useMemo, useState } from 'react';
import { formatTime12Hour } from '../utils/attendanceHelpers';
import { getNextClass, formatCountdown } from '../utils/nextClass';

const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function NextLectureWidget({ subjects, navigateTo }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const nextClass = useMemo(() => getNextClass(subjects, now), [subjects, now]);

  if (!nextClass) {
    return (
      <section className="student-surface rounded-xl p-5 overflow-hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] text-primary font-bold uppercase tracking-wider">Phone Widget</p>
            <h3 className="text-[18px] text-on-surface font-bold mt-1">Next Lecture</h3>
          </div>
          <div className="h-10 w-10 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center">
            <span className="material-symbols-outlined">widgets</span>
          </div>
        </div>
        <div className="mt-5 rounded-xl bg-surface-container-lowest border border-outline-variant/20 p-4">
          <p className="text-[13px] font-bold text-on-surface">No class found</p>
          <p className="text-[11px] text-on-surface-variant mt-1">Load your section schedule to preview the widget.</p>
          <button
            type="button"
            onClick={() => navigateTo('#setup')}
            className="mt-4 bg-primary text-on-primary rounded-lg px-4 py-2 text-[12px] font-bold hover:brightness-110 active:scale-95 transition-all"
          >
            Open Schedule
          </button>
        </div>
      </section>
    );
  }

  const startDay = dayLabels[nextClass.startDate.getDay()];
  const countdown = formatCountdown(nextClass.startDate - now);
  const instructor = nextClass.subject.instructor || 'Staff';
  const location = nextClass.slot.location || 'Classroom';
  const type = nextClass.slot.type || 'LEC';

  return (
    <section className="student-surface rounded-xl p-5 overflow-hidden">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] text-primary font-bold uppercase tracking-wider">Phone Widget Preview</p>
          <h3 className="text-[18px] text-on-surface font-bold mt-1">Next Lecture</h3>
        </div>
        <div className="h-10 w-10 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center">
          <span className="material-symbols-outlined">widgets</span>
        </div>
      </div>

      <div className="mt-5 rounded-[18px] bg-surface-container-lowest border border-outline-variant/25 shadow-xl shadow-black/20 p-4 max-w-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] text-on-surface-variant font-bold uppercase tracking-wider">Starts in</p>
            <p className="text-[28px] leading-none text-primary font-extrabold mt-1">{countdown}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[11px] text-on-surface-variant font-mono">{startDay}</p>
            <p className="text-[14px] text-on-surface font-bold">{formatTime12Hour(nextClass.slot.timeStart)}</p>
          </div>
        </div>

        <div className="mt-4 border-t border-outline-variant/20 pt-4">
          <p className="text-[16px] text-on-surface font-bold truncate">{nextClass.subject.name}</p>
          <p className="text-[12px] text-on-surface-variant mt-1 truncate">{instructor}</p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-primary/10 border border-primary/20 px-3 py-2 min-w-0">
            <p className="text-[9px] text-primary font-bold uppercase">Room</p>
            <p className="text-[12px] text-on-surface font-semibold truncate">{location}</p>
          </div>
          <div className="rounded-lg bg-ai-glow/10 border border-ai-glow/20 px-3 py-2">
            <p className="text-[9px] text-ai-glow font-bold uppercase">Type</p>
            <p className="text-[12px] text-on-surface font-semibold">{type}</p>
          </div>
        </div>
      </div>

      <p className="text-[10px] text-on-surface-variant mt-3">
        This is the in-app version first. A real home-screen widget will need a native Android wrapper later.
      </p>
    </section>
  );
}
