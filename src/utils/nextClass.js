export function buildClassDate(baseDate, day, timeStart) {
  const [hoursRaw, minutesRaw = "0"] = String(timeStart || "00:00").split(":");
  const classDate = new Date(baseDate);
  const daysUntil = (day - classDate.getDay() + 7) % 7;
  classDate.setDate(classDate.getDate() + daysUntil);
  classDate.setHours(parseInt(hoursRaw, 10) || 0, parseInt(minutesRaw, 10) || 0, 0, 0);

  if (classDate <= baseDate) {
    classDate.setDate(classDate.getDate() + 7);
  }

  return classDate;
}

export function getNextClass(subjects, now = new Date()) {
  const upcoming = [];

  subjects.forEach(subject => {
    (subject.schedule || []).forEach((slot, slotIndex) => {
      const startDate = buildClassDate(now, slot.day, slot.timeStart);
      upcoming.push({
        id: `${subject.id}_${slot.day}_${slot.timeStart}_${slotIndex}`,
        subject,
        slot,
        startDate
      });
    });
  });

  return upcoming.sort((a, b) => a.startDate - b.startDate)[0] || null;
}

export function formatCountdown(ms) {
  const totalMinutes = Math.max(0, Math.ceil(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} hr`;
  return `${hours} hr ${minutes} min`;
}
