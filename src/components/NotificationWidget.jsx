import React, { useEffect, useMemo, useState } from 'react';
import { formatTime12Hour } from '../utils/attendanceHelpers';
import { getNextClass, formatCountdown } from '../utils/nextClass';

const reminderPoints = [
  { label: '8 hours before', minutes: 480 },
  { label: '1 hour before', minutes: 60 },
  { label: '15 minutes before', minutes: 15 },
  { label: 'When class starts', minutes: 0 }
];

function getNextReminderLabel(nextClass, now) {
  if (!nextClass) return 'No class reminder yet';

  const minutesUntil = Math.ceil((nextClass.startDate - now) / 60000);
  const upcomingPoint = reminderPoints
    .filter(point => minutesUntil > point.minutes)
    .sort((a, b) => b.minutes - a.minutes)[0] || reminderPoints[reminderPoints.length - 1];

  if (upcomingPoint.minutes === 0) return 'At class start';
  const reminderTime = new Date(nextClass.startDate.getTime() - upcomingPoint.minutes * 60000);
  return `${upcomingPoint.label} (${formatTime12Hour(`${String(reminderTime.getHours()).padStart(2, '0')}:${String(reminderTime.getMinutes()).padStart(2, '0')}`)})`;
}

export default function NotificationWidget({ subjects, navigateTo }) {
  const [now, setNow] = useState(() => new Date());
  const [permission, setPermission] = useState(() => (
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  ));

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const nextClass = useMemo(() => getNextClass(subjects, now), [subjects, now]);
  const statusLabel = permission === 'granted'
    ? 'Reminders On'
    : permission === 'denied'
      ? 'Blocked'
      : permission === 'unsupported'
        ? 'Not Supported'
        : 'Needs Permission';
  const statusClass = permission === 'granted'
    ? 'text-status-safe bg-status-safe/10 border-status-safe/30'
    : permission === 'denied'
      ? 'text-status-critical bg-status-critical/10 border-status-critical/30'
      : 'text-status-warning bg-status-warning/10 border-status-warning/30';

  const requestPermission = async () => {
    if (typeof Notification === 'undefined') {
      setPermission('unsupported');
      return;
    }

    const result = await Notification.requestPermission();
    setPermission(result);
    window.dispatchEvent(new Event('notification-permission-change'));
  };

  const testAlert = () => {
    if (permission === 'granted') {
      new Notification('Class reminder test', {
        body: nextClass
          ? `${nextClass.subject.name} reminder is ready.`
          : 'Notifications are working for My Attendance.',
        tag: 'attendance_test_notification'
      });
    }

    if (navigator.vibrate) {
      navigator.vibrate([250, 120, 250]);
    }
  };

  return (
    <section className="student-surface rounded-xl p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-status-warning/10 border border-status-warning/25 text-status-warning flex items-center justify-center">
            <span className="material-symbols-outlined">notifications_active</span>
          </div>
          <div>
            <p className="text-[10px] text-primary font-bold uppercase tracking-wider">Notification Widget</p>
            <h3 className="text-[18px] text-on-surface font-bold">Class Alerts</h3>
          </div>
        </div>
        <span className={`text-[10px] border px-2.5 py-1 rounded-full font-bold ${statusClass}`}>
          {statusLabel}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant/20 p-3">
          <p className="text-[10px] text-on-surface-variant font-bold uppercase">Next Class</p>
          <p className="text-[13px] text-on-surface font-bold truncate mt-1">
            {nextClass ? nextClass.subject.name : 'No class found'}
          </p>
          <p className="text-[11px] text-on-surface-variant mt-1">
            {nextClass ? `${formatTime12Hour(nextClass.slot.timeStart)} • ${nextClass.slot.location || 'Classroom'}` : 'Load your schedule first'}
          </p>
        </div>

        <div className="rounded-lg bg-primary/10 border border-primary/20 p-3">
          <p className="text-[10px] text-primary font-bold uppercase">Countdown</p>
          <p className="text-[20px] text-primary font-extrabold mt-1">
            {nextClass ? formatCountdown(nextClass.startDate - now) : '--'}
          </p>
        </div>

        <div className="rounded-lg bg-ai-glow/10 border border-ai-glow/20 p-3">
          <p className="text-[10px] text-ai-glow font-bold uppercase">Next Reminder</p>
          <p className="text-[13px] text-on-surface font-semibold mt-1">
            {getNextReminderLabel(nextClass, now)}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        {permission !== 'granted' && permission !== 'unsupported' && (
          <button
            type="button"
            onClick={requestPermission}
            className="bg-primary text-on-primary px-4 py-2.5 rounded-lg text-[12px] font-bold hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-[17px]">notifications</span>
            Enable Alerts
          </button>
        )}

        <button
          type="button"
          onClick={testAlert}
          disabled={permission !== 'granted'}
          className="bg-surface-container border border-outline-variant/30 text-on-surface px-4 py-2.5 rounded-lg text-[12px] font-bold hover:bg-surface-bright/20 active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <span className="material-symbols-outlined text-[17px]">vibration</span>
          Test Alert
        </button>

        <button
          type="button"
          onClick={() => navigateTo('#setup')}
          className="bg-surface-container border border-outline-variant/30 text-on-surface px-4 py-2.5 rounded-lg text-[12px] font-bold hover:bg-surface-bright/20 active:scale-95 transition-all flex items-center justify-center gap-2"
        >
          <span className="material-symbols-outlined text-[17px]">calendar_month</span>
          Schedule
        </button>
      </div>

      <p className="text-[10px] text-on-surface-variant">
        Browser alerts work best when the app is installed/open. Full background phone notifications will need Firebase Cloud Messaging later.
      </p>
    </section>
  );
}
