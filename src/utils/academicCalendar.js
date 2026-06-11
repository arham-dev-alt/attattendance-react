export const addDays = (date, days) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

export const formatDisplayDate = (date) => {
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
};

export const buildAcademicTimeline = (academicCalendar = {}) => {
  if (!academicCalendar.teachingStartDate) return null;

  const teachingStart = new Date(`${academicCalendar.teachingStartDate}T00:00:00`);
  if (Number.isNaN(teachingStart.getTime())) return null;

  const midtermStart = addDays(teachingStart, 56);
  const midtermEnd = addDays(teachingStart, 62);
  const finalStart = addDays(teachingStart, 112);
  const finalEnd = addDays(teachingStart, 125);

  return {
    teachingStart,
    midtermStart,
    midtermEnd,
    finalStart,
    finalEnd
  };
};

export const getNextExamEvent = (subjects = [], academicCalendar = {}) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const exactPapers = subjects
    .filter(subject => subject.paperDate)
    .map(subject => ({
      type: "Exact paper",
      title: subject.name,
      date: new Date(`${subject.paperDate}T00:00:00`),
      time: subject.paperTime || "",
      location: subject.paperLocation || "",
      exact: true
    }))
    .filter(item => item.date >= today && !Number.isNaN(item.date.getTime()))
    .sort((a, b) => a.date - b.date);

  if (exactPapers.length > 0) return exactPapers[0];

  const timeline = buildAcademicTimeline(academicCalendar);
  if (!timeline) return null;

  const estimatedEvents = [
    {
      type: "Estimated midterm window",
      title: "Midterm exams",
      date: timeline.midtermStart,
      endDate: timeline.midtermEnd,
      exact: false
    },
    {
      type: "Estimated final window",
      title: "Final exams",
      date: timeline.finalStart,
      endDate: timeline.finalEnd,
      exact: false
    }
  ];

  return estimatedEvents.find(event => event.endDate >= today) || null;
};
