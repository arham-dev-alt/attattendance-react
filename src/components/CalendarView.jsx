import React, { useState, useEffect, useRef } from 'react';
import { Chart, registerables } from 'chart.js';
import { 
  calculateSubjectStats, 
  calculateGlobalAttendance, 
  calculateStreak,
  formatTime12Hour 
} from '../utils/attendanceHelpers';
import { buildAcademicTimeline } from '../utils/academicCalendar';

// Register Chart.js components
Chart.register(...registerables);

export default function CalendarView({ subjects, academicCalendar, onLogSession, navigateTo }) {
  const [currentCalendarDate, setCurrentCalendarDate] = useState(() => new Date());
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() => new Date());
  
  const chartRef = useRef(null);
  const chartInstanceRef = useRef(null);

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  
  const daysShort = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  const year = currentCalendarDate.getFullYear();
  const month = currentCalendarDate.getMonth();
  const academicTimeline = buildAcademicTimeline(academicCalendar);

  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  
  // Get monday offset (Mon = 0, Sun = 6)
  let startOffset = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;

  // Calendar click handler
  const selectCalendarDay = (dateStr) => {
    setSelectedCalendarDate(new Date(dateStr));
  };

  // Adjust month navigation
  const adjustCalendarMonth = (offset) => {
    const newDate = new Date(currentCalendarDate);
    newDate.setMonth(newDate.getMonth() + offset);
    setCurrentCalendarDate(newDate);
  };

  // Compile calendar day cells
  const dayCells = [];
  const selectedDateStr = selectedCalendarDate.toISOString().split("T")[0];

  for (let d = 1; d <= daysInMonth; d++) {
    const dateVal = new Date(year, month, d);
    const dateStr = dateVal.toISOString().split("T")[0];
    const dow = dateVal.getDay();

    let totalScheduled = 0;
    let loggedPresent = 0;
    let loggedAbsent = 0;
    let loggedLeave = 0;
    const papersOnDate = subjects.filter(subj => subj.paperDate === dateStr);
    const isMidtermWindow = academicTimeline && dateVal >= academicTimeline.midtermStart && dateVal <= academicTimeline.midtermEnd;
    const isFinalWindow = academicTimeline && dateVal >= academicTimeline.finalStart && dateVal <= academicTimeline.finalEnd;

    subjects.forEach(subj => {
      const scheduledOnDay = (subj.schedule || []).some(s => s.day === dow);
      if (scheduledOnDay) {
        totalScheduled++;
        const log = (subj.history || []).find(h => h.date === dateStr);
        if (log) {
          if (log.status === "present") loggedPresent++;
          else if (log.status === "absent") loggedAbsent++;
          else if (log.status === "leave") loggedLeave++;
        }
      }
    });

    let statusDotColor = "";
    let bgStyle = "";
    let borderStyle = "border-outline-variant/10";
    
    let evalCount = loggedPresent + loggedAbsent;
    if (totalScheduled > 0) {
      if (evalCount > 0) {
        let pct = (loggedPresent / evalCount) * 100;
        if (pct >= 85) {
          statusDotColor = "bg-status-safe";
          bgStyle = "bg-status-safe/5 hover:border-status-safe/50";
          borderStyle = "border-status-safe/25";
        } else if (pct >= 50) {
          statusDotColor = "bg-status-warning";
          bgStyle = "bg-status-warning/5 hover:border-status-warning/50";
          borderStyle = "border-status-warning/25";
        } else {
          statusDotColor = "bg-status-critical";
          bgStyle = "bg-status-critical/5 hover:border-status-critical/50";
          borderStyle = "border-status-critical/25";
        }
      } else {
        statusDotColor = "bg-outline";
        bgStyle = "hover:border-primary/50";
      }
    } else {
      bgStyle = "opacity-50 hover:bg-surface-slate/10 hover:border-outline-variant/50";
    }

    const isSelected = selectedDateStr === dateStr;
    const activeSelectionClass = isSelected ? "border-2 border-primary bg-primary/5 ring-4 ring-primary/10" : "";

    dayCells.push(
      <div 
        key={dateStr}
        onClick={() => selectCalendarDay(dateStr)} 
        className={`aspect-square relative flex flex-col items-center justify-center rounded-lg border ${borderStyle} ${bgStyle} ${activeSelectionClass} cursor-pointer transition-all duration-200`}
      >
        <span className={`text-[12px] font-bold ${isSelected ? 'text-primary' : 'text-on-surface-variant'}`}>{d}</span>
        {statusDotColor && <div className={`w-1.5 h-1.5 rounded-full ${statusDotColor} mt-1`}></div>}
        {papersOnDate.length > 0 && (
          <span className="material-symbols-outlined absolute top-1 right-1 text-status-warning text-[13px]">assignment</span>
        )}
        {papersOnDate.length === 0 && (isMidtermWindow || isFinalWindow) && (
          <span className={`material-symbols-outlined absolute top-1 right-1 ${isFinalWindow ? "text-ai-glow" : "text-status-warning"} text-[12px]`}>event_note</span>
        )}
      </div>
    );
  }

  // Compile classes for the selected day in side panel
  let dayClasses = [];
  const selectedDow = selectedCalendarDate.getDay();
  subjects.forEach(subj => {
    (subj.schedule || []).forEach(sched => {
      if (sched.day === selectedDow) {
        const log = (subj.history || []).find(h => h.date === selectedDateStr);
        dayClasses.push({
          subjectId: subj.id,
          name: subj.name,
          code: subj.code,
          timeStart: sched.timeStart,
          timeEnd: sched.timeEnd,
          type: sched.type,
          status: log ? log.status : null
        });
      }
    });
  });
  const dayPapers = subjects
    .filter(subj => subj.paperDate === selectedDateStr)
    .sort((a, b) => String(a.paperTime || "23:59").localeCompare(String(b.paperTime || "23:59")));
  const isSelectedMidtermWindow = academicTimeline && selectedCalendarDate >= academicTimeline.midtermStart && selectedCalendarDate <= academicTimeline.midtermEnd;
  const isSelectedFinalWindow = academicTimeline && selectedCalendarDate >= academicTimeline.finalStart && selectedCalendarDate <= academicTimeline.finalEnd;

  // Calculate monthly stats
  const startOfMonth = new Date(year, month, 1);
  const endOfMonth = new Date(year, month + 1, 0);

  let totalPresent = 0;
  let totalAbsent = 0;
  let totalLeave = 0;
  let evaluatedDays = new Set();

  subjects.forEach(subj => {
    (subj.history || []).forEach(log => {
      const logDate = new Date(log.date);
      if (logDate >= startOfMonth && logDate <= endOfMonth) {
        evaluatedDays.add(log.date);
        if (log.status === "present") totalPresent++;
        else if (log.status === "absent") totalAbsent++;
        else if (log.status === "leave") totalLeave++;
      }
    });
  });

  const totalEval = totalPresent + totalAbsent;
  const monthlyRate = totalEval > 0 ? Math.round((totalPresent / totalEval) * 100) : 0;
  const monthlyStreak = calculateStreak(subjects);

  // Check critical flags
  let criticals = subjects.filter(s => {
    const stats = calculateSubjectStats(s);
    return stats.status === "Critical" || stats.status === "Drop Risk";
  });

  // Render Chart.js in useEffect
  useEffect(() => {
    if (!chartRef.current) return;

    // Gather last 5 weeks averages
    let weekLabels = ["Week 1", "Week 2", "Week 3", "Week 4", "Week 5"];
    let weekAverages = [0, 0, 0, 0, 0];
    let targetLine = [75, 75, 75, 75, 75];

    // Seed/calculate date ranges going back from June 2, 2026
    const today = new Date("2026-06-02");
    for (let w = 4; w >= 0; w--) {
      const weekEnd = new Date(today);
      weekEnd.setDate(today.getDate() - (4 - w) * 7);
      const weekStart = new Date(weekEnd);
      weekStart.setDate(weekEnd.getDate() - 6);

      let present = 0;
      let absent = 0;

      subjects.forEach(subj => {
        (subj.history || []).forEach(log => {
          const logDate = new Date(log.date);
          if (logDate >= weekStart && logDate <= weekEnd) {
            if (log.status === "present") present++;
            else if (log.status === "absent") absent++;
          }
        });
      });

      const total = present + absent;
      weekAverages[w] = total > 0 ? Math.round((present / total) * 100) : 80;
    }

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    const ctx = chartRef.current.getContext('2d');
    chartInstanceRef.current = new Chart(ctx, {
      type: 'line',
      data: {
        labels: weekLabels,
        datasets: [
          {
            label: 'Actual Attendance %',
            data: weekAverages,
            borderColor: '#8B5CF6',
            backgroundColor: 'rgba(139, 92, 246, 0.15)',
            fill: true,
            tension: 0.4,
            borderWidth: 3,
            pointBackgroundColor: '#8B5CF6',
            pointHoverRadius: 6
          },
          {
            label: 'Target Limit %',
            data: targetLine,
            borderColor: 'rgba(173, 198, 255, 0.5)',
            borderDash: [5, 5],
            borderWidth: 2,
            fill: false,
            pointRadius: 0
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false
          },
          tooltip: {
            backgroundColor: '#191f31',
            titleColor: '#adc6ff',
            bodyColor: '#dce1fb',
            borderColor: 'rgba(140, 144, 159, 0.3)',
            borderWidth: 0.5
          }
        },
        scales: {
          x: {
            grid: {
              color: 'rgba(66, 71, 84, 0.15)'
            },
            ticks: {
              color: '#c2c6d6',
              font: {
                family: 'Inter',
                size: 11
              }
            }
          },
          y: {
            min: 40,
            max: 100,
            grid: {
              color: 'rgba(66, 71, 84, 0.15)'
            },
            ticks: {
              color: '#c2c6d6',
              font: {
                family: 'Inter',
                size: 11
              }
            }
          }
        }
      }
    });

    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
      }
    };
  }, [subjects, currentCalendarDate]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Month Year Navigator Header */}
      <section className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-[32px] font-bold text-on-surface">
            {monthNames[month]} {year}
          </h2>
          <p className="text-on-surface-variant text-[13px]">See your month at a glance and update missed logs quickly.</p>
        </div>
        <div className="flex gap-2">
          <button 
            onClick={() => adjustCalendarMonth(-1)} 
            className="glass-panel px-4 py-2 rounded-xl flex items-center gap-2 text-on-surface-variant hover:text-primary transition-all duration-200"
          >
            <span className="material-symbols-outlined text-[20px]">chevron_left</span>
            <span className="text-[12px] font-medium">Previous</span>
          </button>
          <button 
            onClick={() => adjustCalendarMonth(1)} 
            className="glass-panel px-4 py-2 rounded-xl flex items-center gap-2 text-on-surface-variant hover:text-primary transition-all duration-200"
          >
            <span className="text-[12px] font-medium">Next</span>
            <span className="material-symbols-outlined text-[20px]">chevron_right</span>
          </button>
        </div>
      </section>

      {/* Main Grid: Calendar Layout + Selected Day Info Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Calendar Grid Container */}
        <div className="lg:col-span-8 student-surface p-6 rounded-xl space-y-4">
          <div className="calendar-grid border-b border-outline-variant/20 pb-2">
            {["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map(day => (
              <div key={day} className="text-center text-[11px] font-bold uppercase tracking-wider text-on-surface-variant opacity-60">
                {day}
              </div>
            ))}
          </div>

          <div className="calendar-grid gap-2">
            {/* Start offset spacers */}
            {Array.from({ length: startOffset }).map((_, idx) => (
              <div key={`spacer-${idx}`} className="aspect-square opacity-20"></div>
            ))}

            {/* Calendar Day nodes */}
            {dayCells}
          </div>

          {/* Calendar Legend indicators */}
          <div className="flex flex-wrap gap-6 pt-4 border-t border-outline-variant/20">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-status-safe"></div>
              <span className="text-[11px] text-on-surface-variant">Full Attendance</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-status-warning"></div>
              <span className="text-[11px] text-on-surface-variant">Partial Attendance</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-status-critical"></div>
              <span className="text-[11px] text-on-surface-variant">Full Absence</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-surface-bright border border-outline-variant/40"></div>
              <span className="text-[11px] text-on-surface-variant">No scheduled classes</span>
            </div>
          </div>
        </div>

        {/* Selected Day sidebar info */}
        <div className="lg:col-span-4 space-y-6">
          <div className="student-surface p-6 rounded-xl relative overflow-hidden group">
            <span className="text-[11px] font-bold text-primary uppercase tracking-widest">Detail Panel</span>
            <h3 className="text-[20px] font-semibold text-on-surface mt-1">
              {daysShort[selectedCalendarDate.getDay()]}, {monthNames[selectedCalendarDate.getMonth()].slice(0, 3)} {selectedCalendarDate.getDate()}
            </h3>

            <div className="mt-6 space-y-4">
              {dayPapers.length > 0 && (
                <div className="space-y-2">
                  {dayPapers.map(paper => (
                    <div key={`paper_${paper.id}`} className="p-3 rounded-lg bg-status-warning/10 border border-status-warning/30 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-[13px] text-on-surface">{paper.name}</p>
                        <span className="text-[9px] px-2 py-0.5 rounded font-bold bg-status-warning/15 text-status-warning border border-status-warning/30">PAPER</span>
                      </div>
                      <p className="text-[10px] text-on-surface-variant font-mono">
                        {paper.paperTime ? formatTime12Hour(paper.paperTime) : "Time not added"}
                        {paper.paperLocation ? ` - ${paper.paperLocation}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {dayPapers.length === 0 && (isSelectedMidtermWindow || isSelectedFinalWindow) && (
                <div className={`${isSelectedFinalWindow ? "bg-ai-glow/10 border-ai-glow/30" : "bg-status-warning/10 border-status-warning/30"} p-3 rounded-lg border`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-[13px] text-on-surface">
                      {isSelectedFinalWindow ? "Estimated final exam window" : "Estimated midterm exam window"}
                    </p>
                    <span className={`text-[9px] px-2 py-0.5 rounded font-bold border ${isSelectedFinalWindow ? "text-ai-glow border-ai-glow/30 bg-ai-glow/15" : "text-status-warning border-status-warning/30 bg-status-warning/15"}`}>
                      ESTIMATE
                    </span>
                  </div>
                  <p className="text-[10px] text-on-surface-variant mt-1">
                    Exact paper details will appear here when the date sheet is added.
                  </p>
                </div>
              )}

              {dayClasses.length === 0 ? (
                dayPapers.length === 0 && <p className="text-[11px] text-on-surface-variant py-4">No scheduled classes for this day.</p>
              ) : (
                dayClasses.map((c, idx) => {
                  let badgeClass = "bg-surface-slate text-on-surface-variant";
                  let statusText = "UNLOGGED";
                  if (c.status === "present") {
                    badgeClass = "bg-status-safe/10 text-status-safe border-status-safe/30 border";
                    statusText = "PRESENT";
                  } else if (c.status === "absent") {
                    badgeClass = "bg-status-critical/10 text-status-critical border-status-critical/30 border";
                    statusText = "ABSENT";
                  } else if (c.status === "leave") {
                    badgeClass = "bg-secondary-container/40 text-secondary border-outline-variant/30 border";
                    statusText = "LEAVE";
                  }

                  return (
                    <div key={idx} className="p-3 rounded-lg bg-surface-container-highest/30 border border-outline-variant/10 space-y-3">
                      <div className="flex justify-between items-center">
                        <div>
                          <p className="font-bold text-[13px] text-on-surface">{c.name}</p>
                          <p className="text-[10px] text-on-surface-variant font-mono mt-0.5">{formatTime12Hour(c.timeStart)} - {formatTime12Hour(c.timeEnd)}</p>
                        </div>
                        <span className={`text-[9px] px-2 py-0.5 rounded font-bold ${badgeClass}`}>{statusText}</span>
                      </div>
                      <div className="flex gap-1.5 justify-end">
                        <button 
                          onClick={() => onLogSession(c.subjectId, selectedDateStr, 'present')} 
                          className="px-2 py-1 rounded bg-status-safe/10 hover:bg-status-safe/25 border border-status-safe/30 text-[10px] text-status-safe transition-colors"
                        >
                          Present
                        </button>
                        <button 
                          onClick={() => onLogSession(c.subjectId, selectedDateStr, 'absent')} 
                          className="px-2 py-1 rounded bg-status-critical/10 hover:bg-status-critical/25 border border-status-critical/30 text-[10px] text-status-critical transition-colors"
                        >
                          Absent
                        </button>
                        <button 
                          onClick={() => onLogSession(c.subjectId, selectedDateStr, 'leave')} 
                          className="px-2 py-1 rounded bg-secondary-container hover:bg-surface-bright border border-outline-variant text-[10px] text-secondary transition-colors"
                        >
                          Leave
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Warning Card box */}
          {criticals.length > 0 && (
            <div className="bg-status-critical/10 border border-status-critical/30 p-6 rounded-xl relative overflow-hidden">
              <div className="absolute -right-4 -bottom-4 w-24 h-24 bg-status-critical/10 rounded-full blur-2xl"></div>
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-status-critical">report</span>
                <div>
                  <h4 className="font-bold text-[13px] text-status-critical">Attendance Alert</h4>
                  <p className="text-[13px] text-on-surface mt-1">
                    High risk detected: {criticals[0].name} has fallen below target zones. Action needed.
                  </p>
                  <button 
                    onClick={() => navigateTo('#recovery')} 
                    className="mt-4 px-4 py-2 bg-status-critical text-white rounded-lg text-[12px] font-semibold hover:bg-status-critical/90 transition-all active:scale-95 shadow-md"
                  >
                    Open Recovery Lab
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Monthly Statistics + Weekly Trend canvas chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4">
        
        {/* Statistics block */}
        <div className="student-surface p-6 rounded-xl">
          <h3 className="text-[20px] font-semibold text-on-surface mb-6">Monthly Summary</h3>
          <div className="grid grid-cols-2 gap-4">
            
            <div className="p-4 rounded-xl bg-surface-container border border-outline-variant/10">
              <p className="text-[11px] font-bold text-on-surface-variant uppercase">AVERAGE RATE</p>
              <p className="text-[32px] font-bold text-primary mt-1">{monthlyRate}%</p>
              <div className="w-full bg-surface-container-highest rounded-full h-1 mt-3">
                <div className="bg-primary h-1 rounded-full" style={{ width: `${monthlyRate}%` }}></div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-container border border-outline-variant/10">
              <p className="text-[11px] font-bold text-on-surface-variant uppercase">EVALUATED DAYS</p>
              <p className="text-[32px] font-bold text-on-surface mt-1">{evaluatedDays.size} Days</p>
              <p className="text-[11px] text-status-safe flex items-center gap-1 mt-2">
                <span className="material-symbols-outlined text-[14px]">trending_up</span>
                Logged in month
              </p>
            </div>

            <div className="p-4 rounded-xl bg-surface-container border border-outline-variant/10">
              <p className="text-[11px] font-bold text-on-surface-variant uppercase">LATE / EXCUSED LEAVES</p>
              <p className="text-[32px] font-bold text-status-warning mt-1">{totalLeave}</p>
            </div>

            <div className="p-4 rounded-xl bg-surface-container border border-outline-variant/10">
              <p className="text-[11px] font-bold text-on-surface-variant uppercase">STREAK</p>
              <p className="text-[32px] font-bold text-ai-glow mt-1">{monthlyStreak} Days</p>
            </div>
            
          </div>
        </div>

        {/* Weekly Trend Line Chart */}
        <div className="student-surface p-6 rounded-xl flex flex-col justify-between">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-[20px] font-semibold text-on-surface">Weekly Trend Analysis</h3>
            <div className="flex gap-2">
              <span className="flex items-center gap-1.5 text-[11px] text-on-surface-variant">
                <div className="w-2 h-2 rounded-full bg-primary"></div> Target (75%)
              </span>
              <span className="flex items-center gap-1.5 text-[11px] text-on-surface-variant">
                <div className="w-2 h-2 rounded-full bg-ai-glow"></div> Actual
              </span>
            </div>
          </div>
          
          {/* Canvas block */}
          <div className="w-full h-64 relative">
            <canvas ref={chartRef}></canvas>
          </div>
        </div>

      </div>
    </div>
  );
}
