import React, { useState } from 'react';
import { calculateSubjectStats, formatTime12Hour } from '../utils/attendanceHelpers';

export default function DailyAttendance({ subjects, onLogSession, navigateTo }) {
  const [selectedDateStr, setSelectedDateStr] = useState(() => {
    return new Date().toISOString().split("T")[0];
  });

  const selectedDate = new Date(selectedDateStr);
  const dow = selectedDate.getDay(); // 0 = Sun, 1 = Mon, etc.

  // Get scheduled courses for this weekday
  let todayClasses = [];
  subjects.forEach(subj => {
    (subj.schedule || []).forEach(sched => {
      if (sched.day === dow) {
        const log = (subj.history || []).find(h => h.date === selectedDateStr);
        todayClasses.push({
          subjectId: subj.id,
          name: subj.name,
          code: subj.code,
          timeStart: sched.timeStart,
          timeEnd: sched.timeEnd,
          type: sched.type,
          location: sched.location,
          status: log ? log.status : null
        });
      }
    });
  });

  // Sort classes chronologically
  todayClasses.sort((a, b) => a.timeStart.localeCompare(b.timeStart));

  const remainingCount = todayClasses.filter(c => c.status === null).length;
  const lastTime = todayClasses.length > 0 ? formatTime12Hour(todayClasses[todayClasses.length - 1].timeEnd) : "6:00 PM";

  // Build Mon-Fri weekly snapshot
  const startOfWeek = new Date(selectedDate);
  const day = startOfWeek.getDay();
  const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1);
  startOfWeek.setDate(diff);

  let weeklyRates = [];
  let dayBars = [];
  const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri"];

  for (let i = 0; i < 5; i++) {
    const curDate = new Date(startOfWeek);
    curDate.setDate(startOfWeek.getDate() + i);
    const dateStr = curDate.toISOString().split("T")[0];

    let dayPresent = 0;
    let dayAbs = 0;
    let totalHeld = 0;
    let isActiveToday = dateStr === selectedDateStr;

    subjects.forEach(subj => {
      const scheduledOnDay = (subj.schedule || []).some(s => s.day === (i + 1));
      if (scheduledOnDay) {
        totalHeld++;
        const log = (subj.history || []).find(h => h.date === dateStr);
        if (log) {
          if (log.status === "present") dayPresent++;
          else if (log.status === "absent") dayAbs++;
        }
      }
    });

    let dayPct = 0;
    let evaluationCount = dayPresent + dayAbs;
    if (evaluationCount > 0) {
      dayPct = Math.round((dayPresent / evaluationCount) * 100);
    } else if (totalHeld > 0) {
      dayPct = 0;
    } else {
      dayPct = 100; // default for no classes scheduled
    }

    if (totalHeld > 0) {
      weeklyRates.push(dayPct);
    }

    let barColor = "bg-surface-slate";
    if (dayPct >= 75) barColor = "bg-status-safe";
    else if (dayPct >= 65) barColor = "bg-status-warning";
    else barColor = "bg-status-critical";

    const isFuture = curDate > new Date();
    dayBars.push({
      name: dayNames[i],
      pct: dayPct,
      color: barColor,
      isFuture,
      isActiveToday,
      present: dayPresent,
      total: evaluationCount,
      totalHeld
    });
  }

  const weeklyAvg = weeklyRates.length > 0 
    ? Math.round(weeklyRates.reduce((a, b) => a + b, 0) / weeklyRates.length) 
    : 0;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Title section */}
      <div>
        <p className="text-primary text-[11px] font-bold uppercase tracking-widest mb-1">Daily Log</p>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <h2 className="text-[32px] font-bold text-on-surface flex items-center gap-3">
              <input 
                type="date" 
                value={selectedDateStr}
                onChange={(e) => setSelectedDateStr(e.target.value)}
                className="bg-surface-container-lowest border-outline-variant/30 text-on-surface rounded-lg p-2 text-[20px] font-bold focus:border-primary transition-all cursor-pointer outline-none"
              />
            </h2>
            <p className="text-on-surface-variant text-[13px]">Pick a date and mark each scheduled class.</p>
          </div>
          <div className="bg-primary-container/20 border border-primary/30 px-4 py-3 rounded-xl backdrop-blur-md">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>timer</span>
              </div>
              <div>
                <p className="text-on-surface font-bold text-[13px]">{remainingCount} Classes Remaining</p>
                <p className="text-on-surface-variant text-[11px]">
                  {remainingCount === 0 ? "All classes logged for this day!" : `Est. complete logging by ${lastTime}`}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Subject bento overview cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-risk-grid-gap">
        {subjects.slice(0, 4).map(subj => {
          const stats = calculateSubjectStats(subj);
          return (
            <div key={subj.id} className={`student-surface p-4 rounded-xl border ${stats.statusBorder} ${stats.statusBg}`}>
              <p className={`${stats.statusColor} text-[11px] uppercase font-bold`}>{stats.status}</p>
              <p className="text-[20px] font-bold text-on-surface">{stats.attendanceRate}%</p>
              <p className="text-on-surface-variant text-[11px] mt-1 truncate">{subj.name}</p>
            </div>
          );
        })}
      </div>

      {/* Class Sessions List */}
      <section className="space-y-4">
        <h3 className="text-[11px] font-bold text-on-surface-variant uppercase mb-2">Sessions scheduled for selected day</h3>
        <div className="space-y-4">
          {todayClasses.length === 0 ? (
            <div className="student-surface p-8 rounded-xl text-center text-on-surface-variant">
              <span className="material-symbols-outlined text-[48px] text-surface-slate mb-2">hotel</span>
              <p className="text-[13px]">No classes scheduled for this day.</p>
            </div>
          ) : (
            todayClasses.map(c => {
              const badgeColor = c.type === "LAB" ? "text-ai-glow" : c.type === "SEM" ? "text-tertiary" : "text-primary";
              const isPresent = c.status === "present";
              const isAbsent = c.status === "absent";
              const isLeave = c.status === "leave";

              return (
                <div key={c.subjectId + c.timeStart} className="student-surface rounded-xl overflow-hidden transition-all hover:-translate-y-0.5">
                  <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="flex items-start gap-4">
                      <div className="mt-1 flex flex-col items-center shrink-0">
                        <p className="text-primary font-bold font-mono text-[13px]">{formatTime12Hour(c.timeStart)}</p>
                        <div className="w-px h-8 bg-outline-variant/30 my-1"></div>
                        <p className="text-on-surface-variant text-[11px] font-mono">{formatTime12Hour(c.timeEnd)}</p>
                      </div>
                      <div>
                        <h4 className="text-[20px] font-semibold text-on-surface">{c.name}</h4>
                        <div className="flex items-center gap-3 mt-1 text-on-surface-variant text-[13px] flex-wrap">
                          <span className="flex items-center gap-1">
                            <span className="material-symbols-outlined text-[16px]">location_on</span>
                            {c.location}
                          </span>
                          <span className={`bg-surface-bright/40 ${badgeColor} text-[10px] px-2 py-0.5 rounded uppercase font-bold`}>{c.type}</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-3 gap-2 shrink-0">
                      <button 
                        onClick={() => onLogSession(c.subjectId, selectedDateStr, 'present')} 
                        className={`flex flex-col items-center justify-center p-2 rounded-xl transition-all active:scale-95 border ${isPresent ? 'bg-status-safe/20 border-status-safe text-status-safe ring-2 ring-white/20' : 'bg-status-safe/5 border-status-safe/20 text-status-safe opacity-50 hover:opacity-100'}`}
                      >
                        <span className="material-symbols-outlined text-xl mb-0.5">check_circle</span>
                        <span className="text-[10px] font-medium">Present</span>
                      </button>
                      <button 
                        onClick={() => onLogSession(c.subjectId, selectedDateStr, 'absent')} 
                        className={`flex flex-col items-center justify-center p-2 rounded-xl transition-all active:scale-95 border ${isAbsent ? 'bg-status-critical/20 border-status-critical text-status-critical ring-2 ring-white/20' : 'bg-status-critical/5 border-status-critical/20 text-status-critical opacity-50 hover:opacity-100'}`}
                      >
                        <span className="material-symbols-outlined text-xl mb-0.5">cancel</span>
                        <span className="text-[10px] font-medium">Absent</span>
                      </button>
                      <button 
                        onClick={() => onLogSession(c.subjectId, selectedDateStr, 'leave')} 
                        className={`flex flex-col items-center justify-center p-2 rounded-xl transition-all active:scale-95 border ${isLeave ? 'bg-secondary-container/30 border-outline text-secondary ring-2 ring-white/20' : 'bg-secondary-container/5 border-outline-variant/20 text-secondary opacity-50 hover:opacity-100'}`}
                      >
                        <span className="material-symbols-outlined text-xl mb-0.5">event_busy</span>
                        <span className="text-[10px] font-medium">Leave</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Weekly Snapshot Section */}
      <section className="mt-10">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[11px] font-bold text-on-surface-variant uppercase">Weekly snapshot of evaluated classes</h3>
          <span className="text-[12px] font-semibold text-primary">Target: 75%+</span>
        </div>
        <div className="student-surface p-6 rounded-xl">
          <div className="flex items-end justify-between h-32 gap-2 mb-4">
            {dayBars.map((bar, idx) => (
              <div 
                key={idx} 
                className={`flex-grow flex flex-col items-center gap-2 h-full justify-end group ${bar.isFuture ? 'opacity-30' : ''}`}
              >
                <div 
                  className={`${bar.color} w-full rounded-t-lg transition-all duration-300 hover:brightness-125 relative`}
                  style={{ height: `${bar.pct === 0 && bar.totalHeld > 0 ? '5%' : bar.pct + '%'}` }}
                >
                  <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-surface-bright px-2 py-1 rounded text-[10px] border border-outline-variant opacity-0 group-hover:opacity-100 transition-opacity z-10 whitespace-nowrap">
                    {bar.pct}% ({bar.present}/{bar.total})
                  </div>
                </div>
                <span className={`text-[11px] uppercase ${bar.isActiveToday ? 'text-primary font-bold' : 'text-on-surface-variant'}`}>
                  {bar.name}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-4 pt-4 border-t border-outline-variant/30">
            <div className="flex-1">
              <div className="flex justify-between items-center mb-1">
                <span className="text-[11px] text-on-surface-variant">Weekly Average</span>
                <span className="text-[13px] font-bold text-on-surface">{weeklyAvg}%</span>
              </div>
              <div className="w-full bg-surface-container rounded-full h-1.5 overflow-hidden">
                <div 
                  className="bg-gradient-to-r from-status-warning to-status-safe h-full rounded-full" 
                  style={{ width: `${weeklyAvg}%` }}
                ></div>
              </div>
            </div>
            <button 
              onClick={() => navigateTo('#calendar')} 
              className="bg-surface-bright text-on-surface p-2 rounded-xl border border-outline-variant/30 hover:bg-surface-charcoal transition-colors"
            >
              <span className="material-symbols-outlined">analytics</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
