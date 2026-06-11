import React from 'react';
import { 
  calculateSubjectStats, 
  calculateGlobalAttendance, 
  calculateStreak, 
  calculateRecoveryTarget,
  formatTime12Hour
} from '../utils/attendanceHelpers';
import { buildAcademicTimeline, formatDisplayDate, getNextExamEvent } from '../utils/academicCalendar';
import NextLectureWidget from './NextLectureWidget';
import NotificationWidget from './NotificationWidget';

export default function Dashboard({ subjects, academicCalendar, navigateTo, exportToPDF, selectRecoverySubject, toggleGroqChat, isAdmin }) {
  const globalRate = calculateGlobalAttendance(subjects);
  
  // Calculate overall classes held and missed
  let totalHeld = 0;
  let totalMissed = 0;
  subjects.forEach(s => {
    const stats = calculateSubjectStats(s);
    totalHeld += stats.totalClasses;
    totalMissed += stats.absent;
  });

  const longestStreak = calculateStreak(subjects);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const upcomingPapers = subjects
    .filter(subject => subject.paperDate)
    .map(subject => {
      const date = new Date(`${subject.paperDate}T00:00:00`);
      return { subject, date };
    })
    .filter(item => item.date >= today)
    .sort((a, b) => a.date - b.date)
    .slice(0, 4);
  const academicTimeline = buildAcademicTimeline(academicCalendar);
  const nextExamEvent = getNextExamEvent(subjects, academicCalendar);

  // Status standing calculations
  let standingText = "Safe";
  let standingColor = "text-status-safe";
  if (globalRate < 65) {
    standingText = "Drop Risk";
    standingColor = "text-status-drop";
  } else if (globalRate < 70) {
    standingText = "Critical";
    standingColor = "text-status-critical";
  } else if (globalRate < 75) {
    standingText = "Warning";
    standingColor = "text-status-warning";
  }

  // Circular gauge config
  const radius = 70;
  const circumference = radius * 2 * Math.PI;
  const strokeDashoffset = circumference - (globalRate / 100 * circumference);

  // Smart Advisor Text
  let criticalCourses = subjects.filter(s => {
    const stats = calculateSubjectStats(s);
    return stats.status === "Critical" || stats.status === "Drop Risk";
  });

  let advisorHtml = "";
  if (subjects.length === 0) {
    advisorHtml = isAdmin
      ? "Add your subjects in Semester Setup to start tracking attendance and risk level."
      : "Load your section schedule to start tracking your attendance and risk level.";
  } else if (criticalCourses.length > 0) {
    const namesStr = criticalCourses.map(c => c.name).join(", and ");
    advisorHtml = `${namesStr} needs attention. Open Recovery Lab to see exactly how many classes you should attend next.`;
  } else if (globalRate < 75) {
    advisorHtml = `Your total standing is ${standingText} at ${globalRate}%. You are close to the safe zone, so try to attend the next few scheduled classes.`;
  } else {
    advisorHtml = `You are safe at ${globalRate}%. Keep logging your classes so your plan stays accurate.`;
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header and top buttons */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h2 className="text-[32px] font-bold text-primary tracking-tight">Attendance Dashboard</h2>
          <p className="text-on-surface-variant mt-1 text-[13px]">Your classes, risk level, and recovery plan in one place.</p>
        </div>
        <div className="flex gap-2">
          <button 
            onClick={() => navigateTo('#attendance')} 
            className="bg-primary text-on-primary font-bold text-[13px] py-2 px-4 rounded-lg flex items-center gap-1.5 hover:brightness-110 active:scale-95 duration-200"
          >
            <span className="material-symbols-outlined text-[18px]">add_task</span>
            Log Attendance
          </button>
          <button 
            onClick={exportToPDF} 
            className="glass-card text-primary font-bold text-[13px] py-2 px-4 rounded-lg flex items-center gap-1.5 hover:bg-surface-bright/10 active:scale-95 duration-200"
          >
            <span className="material-symbols-outlined text-[18px]">picture_as_pdf</span>
            Download PDF
          </button>
        </div>
      </div>

      {/* Bento Grid layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-card-gap">
        {/* Progress Gauge */}
        <div className="md:col-span-5 lg:col-span-4 student-surface p-6 rounded-xl flex flex-col items-center justify-center space-y-4">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant self-start">Global Progress</h2>
          
          <div className="relative flex items-center justify-center">
            <svg className="w-40 h-40">
              <circle className="text-surface-container-highest" cx="80" cy="80" fill="transparent" r="70" stroke="currentColor" strokeWidth="10"></circle>
              <circle 
                className="text-primary progress-ring__circle" 
                cx="80" 
                cy="80" 
                fill="transparent" 
                r="70" 
                stroke="currentColor" 
                strokeWidth="10"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
              ></circle>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[32px] font-extrabold text-primary">{globalRate}%</span>
              <span className="text-[11px] text-on-surface-variant">Overall</span>
            </div>
          </div>

          <div className="w-full flex justify-between text-[11px] text-on-surface-variant px-4">
            <span>Target: 75%</span>
            <span className={`${standingColor} font-bold`}>Standing: {standingText}</span>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="md:col-span-7 lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-card-gap">
          <div className="student-surface p-6 rounded-xl flex flex-col justify-between">
            <div>
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant mb-4">Classes Held</h2>
              <div className="space-y-1">
                <p className="text-[32px] font-extrabold text-on-surface">{totalHeld}</p>
                <p className="text-[13px] text-on-surface-variant">Logged sessions this term</p>
              </div>
            </div>
            <button 
              onClick={() => navigateTo('#setup')} 
              className="mt-4 bg-surface-bright/20 border border-outline-variant/30 text-on-surface font-bold text-[12px] py-2 px-4 rounded-lg w-full flex items-center justify-center gap-2 hover:bg-surface-bright/45 active:scale-[0.98] transition-all"
            >
              <span className="material-symbols-outlined text-[16px]">menu_book</span>
              {isAdmin ? "Manage Subjects" : "View Schedule"}
            </button>
          </div>

          <div className="flex flex-col gap-card-gap">
            <div className="student-surface p-5 rounded-xl flex items-center gap-4">
              <div className="bg-status-safe/10 p-3 rounded-lg">
                <span className="material-symbols-outlined text-status-safe" style={{ fontVariationSettings: "'FILL' 1" }}>workspace_premium</span>
              </div>
              <div>
                <p className="text-[12px] text-on-surface-variant font-medium">Longest Attendance Streak</p>
                <p className="text-[20px] font-semibold text-on-surface">{longestStreak} Days</p>
              </div>
            </div>

            <div className="student-surface p-5 rounded-xl flex items-center gap-4">
              <div className="bg-status-critical/10 p-3 rounded-lg">
                <span className="material-symbols-outlined text-status-critical">event_busy</span>
              </div>
              <div>
                <p className="text-[12px] text-on-surface-variant font-medium">Total Missed Classes</p>
                <p className="text-[20px] font-semibold text-status-critical">{totalMissed}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <NextLectureWidget subjects={subjects} navigateTo={navigateTo} />

      <NotificationWidget subjects={subjects} navigateTo={navigateTo} />

      {(academicTimeline || nextExamEvent) && (
        <section className="student-surface p-5 rounded-xl space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[20px]">event_upcoming</span>
                Exam Timeline
              </h2>
              <p className="text-[11px] text-on-surface-variant mt-1">
                Estimates come from the teaching start date. Exact paper dates appear when the date sheet is added.
              </p>
            </div>
            {nextExamEvent && (
              <div className="bg-primary/10 border border-primary/25 rounded-lg px-3 py-2 min-w-[220px]">
                <p className="text-[10px] text-primary uppercase font-bold">{nextExamEvent.exact ? "Next Exam" : "Next Estimated Exam"}</p>
                <p className="text-[13px] text-on-surface font-semibold truncate">{nextExamEvent.title}</p>
                <p className="text-[11px] text-on-surface-variant">
                  {formatDisplayDate(nextExamEvent.date)}
                  {nextExamEvent.endDate ? ` - ${formatDisplayDate(nextExamEvent.endDate)}` : ""}
                  {nextExamEvent.time ? ` at ${formatTime12Hour(nextExamEvent.time)}` : ""}
                </p>
              </div>
            )}
          </div>

          {academicTimeline && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-surface-container/60 border border-outline-variant/20 rounded-lg p-3">
                <p className="text-[10px] text-on-surface-variant uppercase font-bold">Teaching Start</p>
                <p className="text-[13px] text-on-surface font-semibold mt-1">{formatDisplayDate(academicTimeline.teachingStart)}</p>
              </div>
              <div className="bg-status-warning/10 border border-status-warning/25 rounded-lg p-3">
                <p className="text-[10px] text-status-warning uppercase font-bold">Midterm Window</p>
                <p className="text-[13px] text-on-surface font-semibold mt-1">
                  {formatDisplayDate(academicTimeline.midtermStart)} - {formatDisplayDate(academicTimeline.midtermEnd)}
                </p>
              </div>
              <div className="bg-ai-glow/10 border border-ai-glow/25 rounded-lg p-3">
                <p className="text-[10px] text-ai-glow uppercase font-bold">Final Window</p>
                <p className="text-[13px] text-on-surface font-semibold mt-1">
                  {formatDisplayDate(academicTimeline.finalStart)} - {formatDisplayDate(academicTimeline.finalEnd)}
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {upcomingPapers.length > 0 && (
        <section className="student-surface p-5 rounded-xl space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[20px]">event_note</span>
                Upcoming Papers
              </h2>
              <p className="text-[11px] text-on-surface-variant mt-1">Session-ending paper dates for your subjects.</p>
            </div>
            <button onClick={() => navigateTo('#setup')} className="text-primary text-[12px] font-medium hover:underline">
              View All
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {upcomingPapers.map(({ subject, date }) => (
              <div key={`${subject.id}_${subject.paperDate}`} className="bg-status-warning/10 border border-status-warning/25 rounded-lg p-3">
                <p className="text-[12px] font-bold text-on-surface truncate">{subject.name}</p>
                <p className="text-[11px] text-status-warning font-semibold mt-1">
                  {date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                  {subject.paperTime ? ` at ${formatTime12Hour(subject.paperTime)}` : ""}
                </p>
                {subject.paperLocation && (
                  <p className="text-[10px] text-on-surface-variant mt-1 truncate">{subject.paperLocation}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Subject Cards Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">Subject Analytics</h2>
          <button onClick={() => navigateTo('#setup')} className="text-primary text-[12px] font-medium hover:underline">
            {isAdmin ? "Edit Curriculum" : "View Schedule"}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-card-gap">
          {subjects.length === 0 ? (
            <p className="text-[11px] text-on-surface-variant py-8 col-span-full text-center">
              {isAdmin ? "No subjects found. Open Setup to add classes." : "No subjects found. Open Schedule and load your section timetable."}
            </p>
          ) : (
            subjects.map(subj => {
              const stats = calculateSubjectStats(subj);
              let progColor = "bg-status-safe";
              if (stats.status === "Warning") progColor = "bg-status-warning";
              else if (stats.status === "Critical") progColor = "bg-status-critical";
              else if (stats.status === "Drop Risk") progColor = "bg-status-drop";

              const detailText = stats.attendanceRate >= subj.minAttendance 
                ? `Can skip ${stats.skipAllowance} classes`
                : `Needs ${calculateRecoveryTarget(subj)} consecutive classes`;

              return (
                <div key={subj.id} className="student-surface p-5 rounded-xl space-y-4 relative group hover:-translate-y-0.5 transition-all">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="text-[16px] text-on-surface font-bold truncate max-w-[150px]">{subj.name}</h3>
                      <p className="text-[11px] text-on-surface-variant font-mono mt-0.5">{subj.code} • {subj.instructor}</p>
                    </div>
                    <div className={`${stats.statusBg} ${stats.statusBorder} ${stats.statusColor} px-2 py-0.5 rounded text-[10px] font-bold border`}>
                      {stats.status.toUpperCase()}
                    </div>
                  </div>
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-[12px] text-on-surface-variant font-medium">Attendance</p>
                      <p className="text-[28px] text-primary font-bold">{stats.attendanceRate}%</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-on-surface-variant">{stats.present}/{stats.totalClasses} classes</p>
                      <p className={`text-[11px] font-bold ${stats.attendanceRate >= subj.minAttendance ? 'text-status-safe' : 'text-status-critical'}`}>{detailText}</p>
                    </div>
                  </div>
                  <div className="w-full bg-surface-container rounded-full h-1.5 overflow-hidden">
                    <div className={`${progColor} h-1.5 rounded-full`} style={{ width: `${stats.attendanceRate}%` }}></div>
                  </div>
                  <div className="pt-2 border-t border-outline-variant/20 flex justify-between items-center text-[11px]">
                    <span className="text-on-surface-variant">Target: {subj.minAttendance}%</span>
                    <button 
                      onClick={() => {
                        selectRecoverySubject(subj.id);
                        navigateTo('#recovery');
                      }} 
                      className="text-primary hover:underline font-medium"
                    >
                      Recovery Plan
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Smart Advisor Panel */}
      <section className="glass-effect ai-card-glow rounded-xl p-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 p-4 opacity-10">
          <span className="material-symbols-outlined text-[100px]" style={{ fontVariationSettings: "'wght' 300" }}>auto_awesome</span>
        </div>
        <div className="relative z-10 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-ai-glow to-primary flex items-center justify-center shadow-lg shadow-purple-500/20">
              <span className="material-symbols-outlined text-white" style={{ fontVariationSettings: "'FILL' 1" }}>psychology</span>
            </div>
            <div>
              <h2 className="text-[20px] font-semibold text-on-surface">Smart Advisor</h2>
              <p className="text-[11px] text-ai-glow font-bold uppercase tracking-wider">Friendly guidance</p>
            </div>
          </div>
          <div className="bg-surface-container/50 p-4 rounded-lg border border-outline-variant/20">
            <p className="text-[13px] text-on-surface-variant leading-relaxed font-sans" dangerouslySetInnerHTML={{ __html: advisorHtml }}></p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button 
              onClick={toggleGroqChat} 
              className="bg-ai-glow/10 text-ai-glow border border-ai-glow/30 px-3 py-1.5 rounded-full text-[11px] font-bold hover:bg-ai-glow/20 transition-all"
            >
              Ask AI
            </button>
            <button 
              onClick={() => navigateTo('#recovery')} 
              className="bg-surface-container text-on-surface-variant border border-outline-variant px-3 py-1.5 rounded-full text-[11px] font-bold hover:bg-surface-bright transition-all"
            >
              Simulate recovery options
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
