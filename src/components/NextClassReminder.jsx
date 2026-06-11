import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatTime12Hour } from '../utils/attendanceHelpers';
import { getNextClass, formatCountdown } from '../utils/nextClass';

const REMINDER_POINTS = [
  { key: '8h', minutes: 480, label: '8 hours' },
  { key: '1h', minutes: 60, label: '1 hour' },
  { key: '15m', minutes: 15, label: '15 minutes' },
  { key: 'start', minutes: 0, label: 'now' }
];

function playStartTone() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;

    const ctx = new AudioContext();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(740, ctx.currentTime);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.85);
  } catch {
    // Audio reminders are best-effort because browsers can block autoplay.
  }
}

export default function NextClassReminder({ subjects }) {
  const [now, setNow] = useState(() => new Date());
  const [permission, setPermission] = useState(() => {
    return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  });
  const [activeAlarm, setActiveAlarm] = useState(null);
  const sentRemindersRef = useRef(new Set());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const syncPermission = () => {
      setPermission(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
    };

    window.addEventListener('notification-permission-change', syncPermission);
    return () => window.removeEventListener('notification-permission-change', syncPermission);
  }, []);

  const nextClass = useMemo(() => getNextClass(subjects, now), [subjects, now]);
  const minutesUntil = nextClass ? Math.ceil((nextClass.startDate - now) / 60000) : null;

  const requestPermission = async () => {
    if (typeof Notification === 'undefined') {
      setPermission('unsupported');
      return;
    }

    const result = await Notification.requestPermission();
    setPermission(result);
    window.dispatchEvent(new Event('notification-permission-change'));
  };

  const sendReminder = (point) => {
    if (!nextClass) return;

    const subjectName = nextClass.subject.name;
    const instructor = nextClass.subject.instructor || 'Staff';
    const location = nextClass.slot.location || 'Classroom';
    const startTime = formatTime12Hour(nextClass.slot.timeStart);
    const isStart = point.key === 'start';
    const title = isStart ? `${subjectName} is starting now` : `${subjectName} starts in ${point.label}`;
    const body = `${instructor} • ${location} • ${startTime}`;

    if (permission === 'granted') {
      new Notification(title, {
        body,
        tag: `class_${nextClass.id}_${nextClass.startDate.toISOString()}_${point.key}`,
        renotify: true
      });
    }

    if (isStart) {
      if (navigator.vibrate) {
        navigator.vibrate([500, 180, 500, 180, 700]);
      }
      playStartTone();
      setActiveAlarm({
        title,
        body
      });
    }
  };

  useEffect(() => {
    if (!nextClass || minutesUntil === null || minutesUntil < 0) return;

    REMINDER_POINTS.forEach(point => {
      const reminderId = `${nextClass.id}_${nextClass.startDate.toISOString()}_${point.key}`;
      const shouldSend = point.key === 'start'
        ? minutesUntil <= 0
        : minutesUntil <= point.minutes && minutesUntil > point.minutes - 1;

      if (shouldSend && !sentRemindersRef.current.has(reminderId)) {
        sentRemindersRef.current.add(reminderId);
        sendReminder(point);
      }
    });
  }, [nextClass, minutesUntil, permission]);

  if (!nextClass) {
    return (
      <section className="student-surface rounded-xl p-4 flex items-center gap-3">
        <span className="material-symbols-outlined text-primary">event_available</span>
        <div>
          <p className="text-[13px] font-bold text-on-surface">No upcoming classes</p>
          <p className="text-[11px] text-on-surface-variant">Add your weekly schedule to enable reminders.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="student-surface rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div className="h-11 w-11 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined">alarm</span>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] text-on-surface-variant uppercase font-bold tracking-wider">Next Class</p>
          <h3 className="text-[17px] font-bold text-on-surface truncate">
            {nextClass.subject.name}
          </h3>
          <p className="text-[12px] text-on-surface-variant truncate">
            {nextClass.subject.instructor || 'Staff'} • {nextClass.slot.location || 'Classroom'} • {formatTime12Hour(nextClass.slot.timeStart)}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="bg-surface-container-low rounded-lg border border-outline-variant/20 px-4 py-2 text-center">
          <p className="text-[10px] text-on-surface-variant uppercase font-bold">Starts In</p>
          <p className="text-[20px] text-primary font-extrabold">
            {formatCountdown(nextClass.startDate - now)}
          </p>
        </div>

        {permission !== 'granted' && (
          <button
            type="button"
            onClick={requestPermission}
            className="student-button bg-primary text-on-primary px-4 py-2 text-[12px] font-bold flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-[17px]">notifications_active</span>
            Enable Reminders
          </button>
        )}
      </div>

      {activeAlarm && (
        <div className="fixed inset-x-4 top-20 md:left-auto md:right-6 md:w-96 bg-status-warning text-on-tertiary-fixed rounded-lg shadow-2xl z-[70] p-4 border border-white/30">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[14px] font-extrabold">{activeAlarm.title}</p>
              <p className="text-[12px] mt-1">{activeAlarm.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveAlarm(null)}
              className="material-symbols-outlined text-[18px]"
            >
              close
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
