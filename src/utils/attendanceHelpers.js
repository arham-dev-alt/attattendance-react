// Attendance Tracker Helpers

export function formatTime12Hour(timeValue) {
  if (!timeValue || typeof timeValue !== "string") return "";

  const [hourRaw, minuteRaw = "00"] = timeValue.split(":");
  const hour = parseInt(hourRaw, 10);
  if (Number.isNaN(hour)) return timeValue;

  const minute = minuteRaw.padStart(2, "0").slice(0, 2);
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;

  return `${displayHour}:${minute} ${suffix}`;
}

export function calculateSubjectStats(subj) {
  const history = subj.history || [];
  const present = history.filter(h => h.status === "present").length;
  const absent = history.filter(h => h.status === "absent").length;
  const leave = history.filter(h => h.status === "leave").length;
  
  const totalEvaluated = present + absent;
  const attendanceRate = totalEvaluated > 0 ? (present / totalEvaluated) * 100 : 100;
  
  let status = "Safe";
  let statusColor = "text-status-safe";
  let statusBorder = "border-status-safe/40";
  let statusBg = "bg-status-safe/10";
  if (attendanceRate < 65) {
      status = "Drop Risk";
      statusColor = "text-status-drop";
      statusBorder = "border-status-drop/40";
      statusBg = "bg-status-drop/10";
  } else if (attendanceRate < 70) {
      status = "Critical";
      statusColor = "text-status-critical";
      statusBorder = "border-status-critical/40";
      statusBg = "bg-status-critical/10";
  } else if (attendanceRate < 75) {
      status = "Warning";
      statusColor = "text-status-warning";
      statusBorder = "border-status-warning/40";
      statusBg = "bg-status-warning/10";
  }

  // Skip days calculation: P / (P + A + S) >= Target / 100
  const targetPct = (subj.minAttendance || 75) / 100;
  let skipAllowance = 0;
  if (attendanceRate >= subj.minAttendance) {
      skipAllowance = Math.floor((present / targetPct) - (present + absent));
  }
  if (skipAllowance < 0) skipAllowance = 0;

  return {
      present,
      absent,
      leave,
      totalClasses: history.length,
      attendanceRate: Math.round(attendanceRate * 10) / 10,
      status,
      statusColor,
      statusBorder,
      statusBg,
      skipAllowance
  };
}

export function calculateRecoveryTarget(subj) {
  const stats = calculateSubjectStats(subj);
  if (stats.attendanceRate >= subj.minAttendance) return 0;

  const P = stats.present;
  const A = stats.absent;
  const T = subj.minAttendance / 100;

  // Consecutive classes x: (P + x)/(P + A + x) >= T -> x >= (T(P+A) - P)/(1-T)
  const required = Math.ceil((T * (P + A) - P) / (1 - T));
  return required > 0 ? required : 0;
}

export function calculateGlobalAttendance(subjects) {
  let totalPresent = 0;
  let totalEvaluated = 0;
  subjects.forEach(subj => {
      const stats = calculateSubjectStats(subj);
      totalPresent += stats.present;
      totalEvaluated += stats.present + stats.absent;
  });
  return totalEvaluated > 0 ? Math.round((totalPresent / totalEvaluated) * 1000) / 10 : 0;
}

export function calculateStreak(subjects) {
  // Group history by date
  let allLogs = [];
  subjects.forEach(s => {
      s.history.forEach(log => {
          allLogs.push({ date: log.date, status: log.status });
      });
  });

  const grouped = {};
  allLogs.forEach(l => {
      if (!grouped[l.date]) grouped[l.date] = [];
      grouped[l.date].push(l.status);
  });

  let cleanDates = new Set();
  Object.keys(grouped).forEach(d => {
      const statuses = grouped[d];
      if (!statuses.includes("absent") && statuses.includes("present")) {
          cleanDates.add(d);
      }
  });

  const sorted = Array.from(cleanDates).sort((a,b) => new Date(b) - new Date(a));
  if (sorted.length === 0) return 0;

  let maxStreak = 0;
  let currentStreak = 0;
  let checkDate = new Date();

  // Run backwards to find streak starting today
  for (let i = 0; i < 90; i++) {
      const dateStr = checkDate.toISOString().split("T")[0];
      if (cleanDates.has(dateStr)) {
          currentStreak++;
          if (currentStreak > maxStreak) maxStreak = currentStreak;
      } else {
          const dow = checkDate.getDay();
          let classesScheduled = subjects.some(s => s.schedule.some(sc => sc.day === dow));
          if (classesScheduled) {
              break;
          }
      }
      checkDate.setDate(checkDate.getDate() - 1);
  }
  return maxStreak;
}

// Generate daily history from May 1, 2026 to June 1, 2026 (yesterday)
export function generateSeedData() {
  const defaultSubjects = [
      {
          id: "sub_1",
          name: "Advanced Calculus",
          code: "MAT-402",
          instructor: "Prof. Aris",
          minAttendance: 80,
          weeklyFrequency: 3,
          schedule: [
              {day: 1, timeStart: "09:00", timeEnd: "10:30", type: "LEC", location: "Engineering Hall - Room 402"},
              {day: 3, timeStart: "09:00", timeEnd: "10:30", type: "LEC", location: "Engineering Hall - Room 402"},
              {day: 5, timeStart: "09:00", timeEnd: "10:30", type: "LEC", location: "Engineering Hall - Room 402"}
          ],
          history: []
      },
      {
          id: "sub_2",
          name: "Quantum Ethics",
          code: "PHL-210",
          instructor: "Prof. Thorne",
          minAttendance: 75,
          weeklyFrequency: 2,
          schedule: [
              {day: 2, timeStart: "11:00", timeEnd: "12:30", type: "SEM", location: "Virtual Hub - MS Teams"},
              {day: 4, timeStart: "11:00", timeEnd: "12:30", type: "SEM", location: "Virtual Hub - MS Teams"}
          ],
          history: []
      },
      {
          id: "sub_3",
          name: "Neuromorphic AI",
          code: "CS-505",
          instructor: "Dr. Vance",
          minAttendance: 75,
          weeklyFrequency: 2,
          schedule: [
              {day: 2, timeStart: "14:00", timeEnd: "16:00", type: "LAB", location: "Design Studio - 2nd Floor"},
              {day: 4, timeStart: "14:00", timeEnd: "16:00", type: "LAB", location: "Design Studio - 2nd Floor"}
          ],
          history: []
      },
      {
          id: "sub_4",
          name: "Ethics in Tech",
          code: "PHL-301",
          instructor: "Dr. Davis",
          minAttendance: 70,
          weeklyFrequency: 2,
          schedule: [
              {day: 1, timeStart: "11:00", timeEnd: "12:30", type: "LEC", location: "Engineering Hall - Room 303"},
              {day: 3, timeStart: "11:00", timeEnd: "12:30", type: "LEC", location: "Engineering Hall - Room 303"}
          ],
          history: []
      },
      {
          id: "sub_5",
          name: "Systems Architecture",
          code: "CS-401",
          instructor: "Dr. Davis",
          minAttendance: 80,
          weeklyFrequency: 3,
          schedule: [
              {day: 1, timeStart: "14:00", timeEnd: "15:30", type: "LEC", location: "Engineering Hall - Room 102"},
              {day: 3, timeStart: "14:00", timeEnd: "15:30", type: "LEC", location: "Engineering Hall - Room 102"},
              {day: 5, timeStart: "14:00", timeEnd: "15:30", type: "LEC", location: "Engineering Hall - Room 102"}
          ],
          history: []
      },
      {
          id: "sub_6",
          name: "Data Visualization Lab",
          code: "CS-405",
          instructor: "Prof. Aris",
          minAttendance: 75,
          weeklyFrequency: 2,
          schedule: [
              {day: 2, timeStart: "09:00", timeEnd: "10:30", type: "LAB", location: "Design Studio - 2nd Floor"},
              {day: 4, timeStart: "09:00", timeEnd: "10:30", type: "LAB", location: "Design Studio - 2nd Floor"}
          ],
          history: []
      }
  ];

  const start = new Date("2026-05-01");
  const end = new Date("2026-06-01");

  defaultSubjects.forEach(subj => {
      const schedDays = subj.schedule.map(s => s.day);
      
      let presentProb = 0.8;
      if (subj.code === "MAT-402") presentProb = 0.88;
      else if (subj.code === "PHL-210") presentProb = 0.72;
      else if (subj.code === "CS-505") presentProb = 0.67;
      else if (subj.code === "PHL-301") presentProb = 0.63;
      else if (subj.code === "CS-401") presentProb = 0.82;
      else if (subj.code === "CS-405") presentProb = 0.88;

      let curDate = new Date(start);
      while (curDate <= end) {
          const dow = curDate.getDay();
          if (schedDays.includes(dow)) {
              const dateStr = curDate.toISOString().split('T')[0];
              let status = "present";
              const randVal = Math.random();
              if (randVal > presentProb) {
                  status = Math.random() > 0.8 ? "leave" : "absent";
              }
              subj.history.push({ date: dateStr, status: status });
          }
          curDate.setDate(curDate.getDate() + 1);
      }
  });

  return defaultSubjects;
}
