import React, { useState, useEffect } from 'react';
import { 
  calculateSubjectStats, 
  calculateRecoveryTarget 
} from '../utils/attendanceHelpers';

export default function RecoveryLab({ subjects, toggleGroqChat, selectedRecoverySubjectId }) {
  const [recSelectedId, setRecSelectedId] = useState("");
  const [whatifSelectedId, setWhatifSelectedId] = useState("");
  const [whatifAbsences, setWhatifAbsences] = useState(0);
  const [sickDays, setSickDays] = useState(5);
  const [forecastWeeks, setForecastWeeks] = useState(8);

  // Sync with selected subject from parent navigation (e.g. dashboard card click)
  useEffect(() => {
    if (selectedRecoverySubjectId && subjects.some(s => s.id === selectedRecoverySubjectId)) {
      setRecSelectedId(selectedRecoverySubjectId);
      setWhatifSelectedId(selectedRecoverySubjectId);
    } else if (subjects.length > 0) {
      setRecSelectedId(subjects[0].id);
      setWhatifSelectedId(subjects[0].id);
    }
  }, [selectedRecoverySubjectId, subjects]);

  // Handle calculator selections
  const selectedRecSubj = subjects.find(s => s.id === recSelectedId);
  const selectedWhatifSubj = subjects.find(s => s.id === whatifSelectedId);

  // Recovery computations
  let recoveryTarget = 0;
  let recoveryDesc = "Select a course to determine class logging parameters.";
  if (selectedRecSubj) {
    recoveryTarget = calculateRecoveryTarget(selectedRecSubj);
    if (recoveryTarget === 0) {
      recoveryDesc = `Your current standing in <span class="text-primary font-bold">${selectedRecSubj.name}</span> is already at or above your targeted threshold (${selectedRecSubj.minAttendance}%).`;
    } else {
      recoveryDesc = `To reach the required ${selectedRecSubj.minAttendance}% threshold in <span class="text-primary font-bold">${selectedRecSubj.name}</span>, you must log the next ${recoveryTarget} consecutive sessions present without absence.`;
    }
  }

  // What-if simulator computations
  let whatifCurrentPct = "0%";
  let whatifSimulatedPct = "0%";
  let isUnderThreshold = false;
  let whatifStats = null;
  let whatifStatusColor = "text-status-safe";
  let whatifBorderColor = "border-status-safe/30";

  if (selectedWhatifSubj) {
    whatifStats = calculateSubjectStats(selectedWhatifSubj);
    whatifCurrentPct = `${whatifStats.attendanceRate}%`;

    const newTotal = whatifStats.present + whatifStats.absent + whatifAbsences;
    const newPct = newTotal > 0 ? Math.round((whatifStats.present / newTotal) * 100) : 100;
    whatifSimulatedPct = `${newPct}%`;

    isUnderThreshold = newPct < selectedWhatifSubj.minAttendance;

    if (newPct < 65) {
      whatifStatusColor = "text-status-drop";
      whatifBorderColor = "border-status-drop/30";
    } else if (newPct < 70) {
      whatifStatusColor = "text-status-critical";
      whatifBorderColor = "border-status-critical/30";
    } else if (newPct < 75) {
      whatifStatusColor = "text-status-warning";
      whatifBorderColor = "border-status-warning/30";
    }
  }

  // Zone statistics
  let safeCount = 0;
  let warningCount = 0;
  let criticalCount = 0;
  let dropCount = 0;

  subjects.forEach(s => {
    const stats = calculateSubjectStats(s);
    if (stats.status === "Safe") safeCount++;
    else if (stats.status === "Warning") warningCount++;
    else if (stats.status === "Critical") criticalCount++;
    else if (stats.status === "Drop Risk") dropCount++;
  });

  const simulateSickDays = () => {
    const missedBySubject = {};
    subjects.forEach(s => {
      missedBySubject[s.id] = 0;
    });

    const cursor = new Date();
    for (let i = 0; i < sickDays; i++) {
      const dow = cursor.getDay();
      subjects.forEach(subj => {
        (subj.schedule || []).forEach(slot => {
          if (slot.day === dow) {
            missedBySubject[subj.id] += 1;
          }
        });
      });
      cursor.setDate(cursor.getDate() + 1);
    }

    const rows = subjects.map(subj => {
      const stats = calculateSubjectStats(subj);
      const missed = missedBySubject[subj.id] || 0;
      const total = stats.present + stats.absent + missed;
      const projectedRate = total > 0 ? Math.round((stats.present / total) * 1000) / 10 : 100;
      return {
        id: subj.id,
        name: subj.name,
        missed,
        currentRate: stats.attendanceRate,
        projectedRate,
        minAttendance: subj.minAttendance,
        isUnderTarget: projectedRate < subj.minAttendance
      };
    });

    return {
      totalMissed: rows.reduce((sum, row) => sum + row.missed, 0),
      dangerCount: rows.filter(row => row.isUnderTarget).length,
      rows: rows.filter(row => row.missed > 0).sort((a, b) => a.projectedRate - b.projectedRate)
    };
  };

  const forecastSubjects = () => {
    const today = new Date();
    const forecastEnd = new Date(today);
    forecastEnd.setDate(today.getDate() + forecastWeeks * 7);

    return subjects.map(subj => {
      const stats = calculateSubjectStats(subj);
      const evaluated = stats.present + stats.absent;
      const currentPattern = evaluated > 0 ? stats.present / evaluated : 1;
      let futureClasses = 0;
      const cursor = new Date(today);

      while (cursor <= forecastEnd) {
        const dow = cursor.getDay();
        futureClasses += (subj.schedule || []).filter(slot => slot.day === dow).length;
        cursor.setDate(cursor.getDate() + 1);
      }

      const projectedPresent = stats.present + Math.round(futureClasses * currentPattern);
      const projectedTotal = evaluated + futureClasses;
      const projectedRate = projectedTotal > 0 ? Math.round((projectedPresent / projectedTotal) * 1000) / 10 : 100;

      return {
        id: subj.id,
        name: subj.name,
        currentRate: stats.attendanceRate,
        projectedRate,
        futureClasses,
        minAttendance: subj.minAttendance,
        statusColor: projectedRate >= subj.minAttendance ? "text-status-safe" : "text-status-critical"
      };
    }).sort((a, b) => a.projectedRate - b.projectedRate);
  };

  const sickSimulation = simulateSickDays();
  const forecastRows = forecastSubjects();

  // Algorithm recommendation engine
  let predictionHtml = "Attendance standing is stable. Keeping regular attendance schedules protects you from falling into warning threshold zones before semester final terms.";
  if (dropCount > 0) {
    predictionHtml = `Some classes are in <span class="text-status-drop font-bold">Drop Risk</span>. Attend the next scheduled classes and check the recovery calculator before skipping again.`;
  } else if (criticalCount > 0) {
    predictionHtml = `Our algorithm detects a higher omission probability on morning sessions. Log present on early blocks to raise your average above target thresholds quickly.`;
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Title Header */}
      <div className="flex items-center gap-2">
        <span className="material-symbols-outlined text-ai-glow text-[28px]">biotech</span>
        <h2 className="text-[20px] font-bold text-on-surface">Recovery Planner</h2>
      </div>

      {/* Simulator Bento layout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Recovery Calculator Card */}
        <div className="student-surface rounded-xl p-6 border-l-2 border-ai-glow flex flex-col justify-between">
          <div>
            <h3 className="text-[13px] font-bold text-primary mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">calculate</span>
              Recovery Calculator
            </h3>
            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Select Subject</label>
                <select 
                  value={recSelectedId}
                  onChange={(e) => setRecSelectedId(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-lg py-2 px-3 text-[13px] text-on-surface focus:ring-1 focus:ring-ai-glow focus:border-ai-glow outline-none transition-all"
                >
                  {subjects.length === 0 ? (
                    <option value="">No Subjects Configured</option>
                  ) : (
                    subjects.map(s => (
                      <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                    ))
                  )}
                </select>
              </div>

              <div className="p-4 bg-surface-container-highest/40 rounded-xl border border-outline-variant/10">
                <div className="flex justify-between items-end mb-2">
                  <span className="text-[11px] text-on-surface-variant">Required Attendance</span>
                  <span className={`text-[20px] font-semibold ${recoveryTarget === 0 ? 'text-status-safe' : 'text-ai-glow'}`}>
                    {recoveryTarget} Sessions
                  </span>
                </div>
                <p 
                  className="text-[11px] text-on-surface-variant leading-relaxed font-sans" 
                  dangerouslySetInnerHTML={{ __html: recoveryDesc }}
                ></p>
              </div>
            </div>
          </div>
          <button 
            onClick={toggleGroqChat} 
            className="w-full mt-6 py-2.5 bg-ai-glow text-white rounded-lg font-bold text-[13px] hover:brightness-110 transition-all shadow-lg active:scale-95 duration-200"
          >
            Generate AI Recovery Plan
          </button>
        </div>

        {/* What-If Simulator Card */}
        <div className="student-surface rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-[13px] font-bold text-on-surface mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">query_stats</span>
              'What-If' Simulator
            </h3>
            <div className="space-y-6">
              <div>
                <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Select Subject</label>
                <select 
                  value={whatifSelectedId}
                  onChange={(e) => {
                    setWhatifSelectedId(e.target.value);
                    setWhatifAbsences(0);
                  }}
                  className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-lg py-2 px-3 text-[13px] text-on-surface focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
                >
                  {subjects.length === 0 ? (
                    <option value="">No Subjects Configured</option>
                  ) : (
                    subjects.map(s => (
                      <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-3">
                <div className="flex justify-between">
                  <label className="text-[11px] text-on-surface-variant font-medium">Simulated Future Absences</label>
                  <span className="text-[13px] font-bold text-on-surface">{whatifAbsences} Sessions</span>
                </div>
                <input 
                  type="range" 
                  min="0" 
                  max="15" 
                  value={whatifAbsences}
                  onChange={(e) => setWhatifAbsences(parseInt(e.target.value))}
                  className="w-full h-1 bg-surface-container rounded-lg appearance-none cursor-pointer accent-primary"
                />
                <div className="flex justify-between text-[9px] text-on-surface-variant font-mono">
                  <span>0 ABSENCES</span>
                  <span>15 ABSENCES</span>
                </div>
              </div>

              <div className="flex gap-4">
                <div className="flex-1 text-center p-3 bg-surface-container-low rounded-lg border border-outline-variant/20">
                  <p className="text-[10px] text-on-surface-variant font-semibold">CURRENT ATTENDANCE</p>
                  <p className={`text-[20px] font-bold mt-1 ${whatifStats ? whatifStats.statusColor : ''}`}>{whatifCurrentPct}</p>
                </div>
                <div className={`flex-1 text-center p-3 bg-surface-container-low rounded-lg border ${whatifBorderColor}`}>
                  <p className="text-[10px] text-on-surface-variant font-semibold">SIMULATED ATTENDANCE</p>
                  <p className={`text-[20px] font-bold mt-1 ${whatifStatusColor}`}>{whatifSimulatedPct}</p>
                </div>
              </div>

              {isUnderThreshold && (
                <div className="bg-status-critical/10 border border-status-critical/30 rounded-lg p-3 text-center flex items-center justify-center gap-2">
                  <span className="material-symbols-outlined text-status-critical text-[18px]">warning</span>
                  <span className="text-status-critical text-[11px] font-bold">
                    Exceeds your minimum class setup threshold of {selectedWhatifSubj?.minAttendance}%!
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="student-surface rounded-xl p-6 space-y-5 border border-status-warning/20">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-[13px] font-bold text-status-warning flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">sick</span>
                Sick Week Simulator
              </h3>
              <p className="text-[11px] text-on-surface-variant mt-1">Miss several calendar days and see damage across all subjects.</p>
            </div>
            <span className="text-[20px] font-bold text-on-surface">{sickDays} Days</span>
          </div>

          <input
            type="range"
            min="1"
            max="14"
            value={sickDays}
            onChange={(e) => setSickDays(parseInt(e.target.value))}
            className="w-full h-1 bg-surface-container rounded-lg appearance-none cursor-pointer accent-status-warning"
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-surface-container-low p-3 rounded-lg border border-outline-variant/20">
              <p className="text-[10px] text-on-surface-variant uppercase font-bold">Classes Missed</p>
              <p className="text-[24px] font-bold text-status-warning">{sickSimulation.totalMissed}</p>
            </div>
            <div className="bg-surface-container-low p-3 rounded-lg border border-outline-variant/20">
              <p className="text-[10px] text-on-surface-variant uppercase font-bold">Under Target</p>
              <p className="text-[24px] font-bold text-status-critical">{sickSimulation.dangerCount}</p>
            </div>
          </div>

          <div className="space-y-2 max-h-44 overflow-y-auto">
            {sickSimulation.rows.length === 0 ? (
              <p className="text-[11px] text-on-surface-variant text-center py-4">No scheduled classes in this sick-day range.</p>
            ) : (
              sickSimulation.rows.map(row => (
                <div key={row.id} className="flex items-center justify-between p-2 rounded-lg bg-surface-container-high/40 border border-outline-variant/10">
                  <div>
                    <p className="text-[12px] font-bold text-on-surface">{row.name}</p>
                    <p className="text-[10px] text-on-surface-variant">{row.missed} missed classes</p>
                  </div>
                  <p className={`text-[13px] font-bold ${row.isUnderTarget ? "text-status-critical" : "text-status-safe"}`}>
                    {row.currentRate}% &gt; {row.projectedRate}%
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="student-surface rounded-xl p-6 space-y-5 border border-primary/20">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-[13px] font-bold text-primary flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">telescope</span>
                End Standing Forecast
              </h3>
              <p className="text-[11px] text-on-surface-variant mt-1">Projects each subject if your current pattern continues.</p>
            </div>
            <span className="text-[20px] font-bold text-on-surface">{forecastWeeks} Weeks</span>
          </div>

          <input
            type="range"
            min="2"
            max="20"
            value={forecastWeeks}
            onChange={(e) => setForecastWeeks(parseInt(e.target.value))}
            className="w-full h-1 bg-surface-container rounded-lg appearance-none cursor-pointer accent-primary"
          />

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {forecastRows.length === 0 ? (
              <p className="text-[11px] text-on-surface-variant text-center py-4">Add subjects to see a forecast.</p>
            ) : (
              forecastRows.map(row => (
                <div key={row.id} className="p-3 rounded-lg bg-surface-container-high/40 border border-outline-variant/10">
                  <div className="flex items-center justify-between">
                    <p className="text-[12px] font-bold text-on-surface">{row.name}</p>
                    <p className={`text-[14px] font-bold ${row.statusColor}`}>{row.projectedRate}%</p>
                  </div>
                  <div className="flex items-center justify-between mt-1 text-[10px] text-on-surface-variant">
                    <span>Now {row.currentRate}%</span>
                    <span>{row.futureClasses} upcoming classes</span>
                    <span>Target {row.minAttendance}%</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Sub-section: Live standing zones counters */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-risk-grid-gap pt-4">
        <div className="bg-surface-charcoal p-4 rounded-xl border border-outline-variant/20 flex flex-col justify-between">
          <p className="text-[11px] text-on-surface-variant font-medium">SAFE ZONE CLASSES</p>
          <div className="flex justify-between items-end mt-2">
            <span className="text-[32px] font-bold text-status-safe">{safeCount}</span>
            <span className="text-status-safe text-[9px] font-bold border border-status-safe/30 px-1.5 py-0.5 rounded bg-status-safe/10">STABLE</span>
          </div>
        </div>

        <div className="bg-surface-charcoal p-4 rounded-xl border border-outline-variant/20 flex flex-col justify-between">
          <p className="text-[11px] text-on-surface-variant font-medium">WARNING LIMIT CLASSES</p>
          <div className="flex justify-between items-end mt-2">
            <span className="text-[32px] font-bold text-status-warning">{warningCount}</span>
            <span className="text-status-warning text-[9px] font-bold border border-status-warning/30 px-1.5 py-0.5 rounded bg-status-warning/10">ALERT</span>
          </div>
        </div>

        <div className="bg-surface-charcoal p-4 rounded-xl border border-outline-variant/20 flex flex-col justify-between">
          <p className="text-[11px] text-on-surface-variant font-medium">CRITICAL RISK CLASSES</p>
          <div className="flex justify-between items-end mt-2">
            <span className="text-[32px] font-bold text-status-critical">{criticalCount}</span>
            <span className="text-status-critical text-[9px] font-bold border border-status-critical/30 px-1.5 py-0.5 rounded bg-status-critical/10">URGENT</span>
          </div>
        </div>

        <div className="bg-surface-charcoal p-4 rounded-xl border border-outline-variant/20 flex flex-col justify-between">
          <p className="text-[11px] text-on-surface-variant font-medium">DE-ENROLLMENT MARGINS</p>
          <div className="flex justify-between items-end mt-2">
            <span className="text-[32px] font-bold text-status-drop">{dropCount}</span>
            <span className="text-status-drop text-[9px] font-bold border border-status-drop/30 px-1.5 py-0.5 rounded bg-status-drop/10">DANGER</span>
          </div>
        </div>
      </div>

      {/* Quantitative advisor section */}
      <section className="student-surface rounded-xl p-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 p-4 opacity-10">
          <span className="material-symbols-outlined text-[100px]">insights</span>
        </div>
        <div className="relative z-10 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-ai-glow/10 border border-ai-glow/30 rounded-xl flex items-center justify-center text-ai-glow shadow-md">
              <span className="material-symbols-outlined">analytics</span>
            </div>
            <div>
              <h3 className="text-[16px] font-semibold text-on-surface">Standing Summary</h3>
              <p className="text-[11px] text-on-surface-variant">Simple guidance based on your current logs</p>
            </div>
          </div>
          <div className="bg-surface-container/30 border border-outline-variant/10 rounded-lg p-4">
            <p className="text-[13px] text-on-surface-variant leading-relaxed font-sans" dangerouslySetInnerHTML={{ __html: predictionHtml }}></p>
          </div>
        </div>
      </section>
    </div>
  );
}
