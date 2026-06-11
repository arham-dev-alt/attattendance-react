import React, { useEffect, useState, useRef } from 'react';
import { calculateSubjectStats, formatTime12Hour } from '../utils/attendanceHelpers';
import { buildAcademicTimeline, formatDisplayDate } from '../utils/academicCalendar';

export default function SemesterSetup({ 
  subjects, 
  onSaveSubject, 
  onDeleteSubject, 
  onImportSubjects, 
  onPublishSharedSchedule,
  onLoadSharedSchedule,
  academicCalendar,
  onSaveAcademicCalendar,
  createSharedScheduleLink,
  groqApiKey,
  user,
  isAdmin,
  userProfile
}) {
  const getInitialSharedField = (key) => {
    return new URLSearchParams(window.location.search).get(key) || userProfile?.[key] || "";
  };

  const [subjectId, setSubjectId] = useState("");
  const [name, setName] = useState("");
  const [meta, setMeta] = useState("");
  const [minAttendance, setMinAttendance] = useState(75);
  const [weeklyFrequency, setWeeklyFrequency] = useState(2);
  const [paperDate, setPaperDate] = useState("");
  const [paperTime, setPaperTime] = useState("");
  const [paperLocation, setPaperLocation] = useState("");
  const [sharedDepartment, setSharedDepartment] = useState(() => getInitialSharedField("department"));
  const [sharedSemester, setSharedSemester] = useState(() => getInitialSharedField("semester"));
  const [sharedSection, setSharedSection] = useState(() => getInitialSharedField("section"));
  const [teachingStartDate, setTeachingStartDate] = useState(academicCalendar?.teachingStartDate || "");
  const [isSharingSchedule, setIsSharingSchedule] = useState(false);
  const [isParsingSchedule, setIsParsingSchedule] = useState(false);
  const scheduleImageInputRef = useRef(null);
  const [scheduleSlots, setScheduleSlots] = useState([
    { day: 1, timeStart: "09:00", timeEnd: "10:30", type: "LEC", location: "Classroom" }
  ]);

  useEffect(() => {
    if (!userProfile) return;
    setSharedDepartment(prev => prev || userProfile.department || "");
    setSharedSemester(prev => prev || userProfile.semester || "");
    setSharedSection(prev => prev || userProfile.section || "");
  }, [userProfile]);

  useEffect(() => {
    setTeachingStartDate(academicCalendar?.teachingStartDate || "");
  }, [academicCalendar]);

  const academicTimeline = buildAcademicTimeline(academicCalendar);

  const handleSaveTimeline = () => {
    onSaveAcademicCalendar({
      ...(academicCalendar || {}),
      teachingStartDate
    });
  };

  // Reset form states
  const resetForm = () => {
    setSubjectId("");
    setName("");
    setMeta("");
    setMinAttendance(75);
    setWeeklyFrequency(2);
    setPaperDate("");
    setPaperTime("");
    setPaperLocation("");
    setScheduleSlots([
      { day: 1, timeStart: "09:00", timeEnd: "10:30", type: "LEC", location: "Classroom" }
    ]);
  };

  // Pre-fill form for editing
  const editSubject = (subj) => {
    setSubjectId(subj.id);
    setName(subj.name);
    setMeta(`${subj.code} • ${subj.instructor}`);
    setMinAttendance(subj.minAttendance);
    setWeeklyFrequency(subj.weeklyFrequency);
    setPaperDate(subj.paperDate || "");
    setPaperTime(subj.paperTime || "");
    setPaperLocation(subj.paperLocation || "");
    setScheduleSlots(JSON.parse(JSON.stringify(subj.schedule || [])));
    
    // Smooth scroll to top form
    const formEl = document.getElementById("setup-form-container");
    if (formEl) {
      formEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Add schedule slot row
  const addScheduleSlot = () => {
    setScheduleSlots([
      ...scheduleSlots,
      { day: 1, timeStart: "09:00", timeEnd: "10:30", type: "LEC", location: "Classroom" }
    ]);
  };

  // Remove schedule slot row
  const removeScheduleSlot = (idx) => {
    const updated = [...scheduleSlots];
    updated.splice(idx, 1);
    setScheduleSlots(updated);
  };

  // Update specific field in a schedule slot
  const updateScheduleSlot = (idx, field, value) => {
    const updated = [...scheduleSlots];
    if (field === 'day') {
      updated[idx][field] = parseInt(value);
    } else {
      updated[idx][field] = value;
    }
    setScheduleSlots(updated);
  };

  // Handle Save Submission
  const handleSubmit = (e) => {
    e.preventDefault();

    if (!name.trim()) {
      alert("Please enter a subject name.");
      return;
    }

    // Parse Code & Instructor from meta
    let code = "SUB";
    let instructor = "Staff";
    const metaParts = meta.split(/(?:•|â€¢)/);
    if (metaParts.length > 1) {
      const parts = metaParts;
      code = parts[0].trim();
      instructor = parts.slice(1).join(" ").trim() || "Staff";
    } else {
      code = meta.trim() || "SUB";
    }

    if (meta.includes("•")) {
      const parts = meta.split("•");
      code = parts[0].trim() || "SUB";
      instructor = parts.slice(1).join(" ").trim() || "Staff";
    }

    const payload = {
      id: subjectId || `sub_${Date.now()}`,
      name: name.trim(),
      code,
      instructor,
      minAttendance: parseInt(minAttendance),
      weeklyFrequency: parseInt(weeklyFrequency),
      paperDate,
      paperTime,
      paperLocation: paperLocation.trim(),
      schedule: scheduleSlots
    };

    onSaveSubject(payload);
    resetForm();
    alert("Subject saved successfully!");
  };

  // Handle Delete Click
  const handleDelete = (id) => {
    if (confirm("Remove this subject? This will also clear its attendance logs.")) {
      onDeleteSubject(id);
    }
  };

  const readFileAsDataUrl = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

  const extractJsonObject = (text) => {
    const cleaned = text.replace(/```json|```/g, "").trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end === -1) {
      throw new Error("AI did not return valid JSON.");
    }
    return JSON.parse(cleaned.slice(start, end + 1));
  };

  const handleScheduleScreenshotChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!groqApiKey) {
      alert("AI schedule import is not configured yet. Add the app Groq key before using screenshot import.");
      return;
    }

    if (!file.type.startsWith("image/")) {
      alert("Please upload a schedule screenshot image.");
      return;
    }

    setIsParsingSchedule(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${groqApiKey}`
        },
        body: JSON.stringify({
          model: "meta-llama/llama-4-scout-17b-16e-instruct",
          temperature: 0.1,
          max_completion_tokens: 1200,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: `Read this class schedule screenshot and return only JSON.

Use this shape:
{
  "subjects": [
    {
      "name": "Subject name",
      "code": "Course code or SUB",
      "instructor": "Instructor or Staff",
      "minAttendance": 75,
      "weeklyFrequency": 2,
      "schedule": [
        {
          "day": 1,
          "timeStart": "09:00",
          "timeEnd": "10:30",
          "type": "LEC",
          "location": "Room"
        }
      ]
    }
  ]
}

Rules:
- day must be a number: Sunday 0, Monday 1, Tuesday 2, Wednesday 3, Thursday 4, Friday 5, Saturday 6.
- Convert times to 24-hour HH:mm.
- type must be LEC, LAB, or SEM.
- If code, instructor, location, or minimum attendance are missing, use SUB, Staff, Classroom, and 75.
- Do not use or invent any university, college, campus, or institute name.
- If a subject appears multiple times in the week, keep one subject with multiple schedule rows.`
                },
                {
                  type: "image_url",
                  image_url: {
                    url: dataUrl
                  }
                }
              ]
            }
          ]
        })
      });

      if (!response.ok) {
        const err = await response.json().catch(() => null);
        throw new Error(err?.error?.message || response.statusText);
      }

      const payload = await response.json();
      const content = payload.choices?.[0]?.message?.content || "";
      const parsed = extractJsonObject(content);
      const importedSubjects = Array.isArray(parsed.subjects) ? parsed.subjects : [];

      if (importedSubjects.length === 0) {
        alert("I could not find any subjects in that screenshot.");
        return;
      }

      onImportSubjects(importedSubjects);
      alert(`${importedSubjects.length} subjects imported from screenshot.`);
    } catch (err) {
      alert("Could not read the schedule screenshot: " + err.message);
    } finally {
      setIsParsingSchedule(false);
    }
  };

  const handlePublishShared = async () => {
    setIsSharingSchedule(true);
    try {
      await onPublishSharedSchedule(sharedDepartment, sharedSemester, sharedSection);
      alert("Shared schedule published for this semester and section.");
    } catch (err) {
      alert(err.message);
    } finally {
      setIsSharingSchedule(false);
    }
  };

  const handleLoadShared = async () => {
    setIsSharingSchedule(true);
    try {
      await onLoadSharedSchedule(sharedDepartment, sharedSemester, sharedSection);
      alert("Shared schedule loaded. Your attendance logs will start empty.");
    } catch (err) {
      alert(err.message);
    } finally {
      setIsSharingSchedule(false);
    }
  };

  const handleCopySharedLink = async () => {
    if (!sharedDepartment.trim() || !sharedSemester.trim() || !sharedSection.trim()) {
      alert("Enter department, semester, and section first.");
      return;
    }

    const link = createSharedScheduleLink(sharedDepartment, sharedSemester, sharedSection);
    try {
      await navigator.clipboard.writeText(link);
      alert("Shared schedule link copied.");
    } catch {
      window.prompt("Copy this shared schedule link:", link);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Title Header */}
      <div>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <h2 className="text-[32px] font-bold text-on-surface">Semester Setup</h2>
            <p className="text-on-surface-variant text-[13px] mt-1">
              {isAdmin ? "Add subjects, weekly timings, and attendance targets for a section." : "View or load your section timetable."}
            </p>
          </div>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => scheduleImageInputRef.current?.click()}
                disabled={isParsingSchedule}
                className="bg-ai-glow/10 text-ai-glow border border-ai-glow/30 px-4 py-2 rounded-lg text-[12px] font-bold hover:bg-ai-glow/20 active:scale-95 transition-all disabled:opacity-60 flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">{isParsingSchedule ? "sync" : "image_search"}</span>
                {isParsingSchedule ? "Reading Screenshot..." : "Import Screenshot"}
              </button>
              <input
                ref={scheduleImageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleScheduleScreenshotChange}
              />
            </>
          )}
        </div>
      </div>

      <section className="student-surface p-5 rounded-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-semibold text-primary flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">groups</span>
              Shared Section Schedule
            </h3>
            <p className="text-[11px] text-on-surface-variant mt-1">
              {isAdmin
                ? "Publish a timetable once for a department, semester, and section."
                : "Load the timetable assigned to your department, semester, and section."}
            </p>
          </div>
          {!isAdmin && (
            <span className="text-[10px] text-status-warning bg-status-warning/10 border border-status-warning/30 px-2.5 py-1 rounded">
              Student view
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Department</label>
            <input
              type="text"
              value={sharedDepartment}
              onChange={(e) => setSharedDepartment(e.target.value)}
              placeholder="e.g. CS"
              className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Semester</label>
            <input
              type="text"
              value={sharedSemester}
              onChange={(e) => setSharedSemester(e.target.value)}
              placeholder="e.g. Spring 2026"
              className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Section</label>
            <input
              type="text"
              value={sharedSection}
              onChange={(e) => setSharedSection(e.target.value)}
              placeholder="e.g. B"
              className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none"
            />
          </div>
          <div className="md:col-span-4 flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={handleLoadShared}
              disabled={isSharingSchedule}
              className="flex-1 bg-surface-container border border-outline-variant/30 text-on-surface px-4 py-2.5 rounded-lg text-[12px] font-bold hover:bg-surface-bright/20 active:scale-95 transition-all disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[17px]">cloud_download</span>
              Load Shared
            </button>
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={handlePublishShared}
                  disabled={isSharingSchedule}
                  className="flex-1 bg-primary text-on-primary px-4 py-2.5 rounded-lg text-[12px] font-bold hover:brightness-110 active:scale-95 transition-all disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[17px]">cloud_upload</span>
                  Publish Current
                </button>
                <button
                  type="button"
                  onClick={handleCopySharedLink}
                  className="flex-1 bg-ai-glow/10 text-ai-glow border border-ai-glow/30 px-4 py-2.5 rounded-lg text-[12px] font-bold hover:bg-ai-glow/20 active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[17px]">link</span>
                  Copy Link
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="student-surface p-5 rounded-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-semibold text-primary flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">event_available</span>
              Semester Exam Timeline
            </h3>
            <p className="text-[11px] text-on-surface-variant mt-1">
              Midterms are estimated near the end of week 8. Finals are estimated around weeks 17 to 18.
            </p>
          </div>
          {!academicTimeline && (
            <span className="text-[10px] text-on-surface-variant bg-surface-container-highest px-2.5 py-1 rounded">
              Start date not set
            </span>
          )}
        </div>

        {isAdmin && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Teaching Start Date</label>
              <input
                type="date"
                value={teachingStartDate}
                onChange={(e) => setTeachingStartDate(e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none"
              />
            </div>
            <div className="md:col-span-3">
              <button
                type="button"
                onClick={handleSaveTimeline}
                className="w-full bg-primary text-on-primary px-4 py-2.5 rounded-lg text-[12px] font-bold hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[17px]">save</span>
                Save Timeline
              </button>
            </div>
          </div>
        )}

        {academicTimeline && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-surface-container/60 border border-outline-variant/20 rounded-lg p-3">
              <p className="text-[10px] text-on-surface-variant uppercase font-bold">Teaching Starts</p>
              <p className="text-[13px] text-on-surface font-semibold mt-1">{formatDisplayDate(academicTimeline.teachingStart)}</p>
            </div>
            <div className="bg-status-warning/10 border border-status-warning/25 rounded-lg p-3">
              <p className="text-[10px] text-status-warning uppercase font-bold">Midterm Estimate</p>
              <p className="text-[13px] text-on-surface font-semibold mt-1">
                {formatDisplayDate(academicTimeline.midtermStart)} - {formatDisplayDate(academicTimeline.midtermEnd)}
              </p>
            </div>
            <div className="bg-ai-glow/10 border border-ai-glow/25 rounded-lg p-3">
              <p className="text-[10px] text-ai-glow uppercase font-bold">Final Estimate</p>
              <p className="text-[13px] text-on-surface font-semibold mt-1">
                {formatDisplayDate(academicTimeline.finalStart)} - {formatDisplayDate(academicTimeline.finalEnd)}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Add / Edit Form Container */}
      {isAdmin ? (
      <div id="setup-form-container" className="student-surface p-6 rounded-xl space-y-6">
        <h3 className="text-[20px] font-semibold text-primary flex items-center gap-2 border-b border-outline-variant/20 pb-3">
          <span className="material-symbols-outlined text-primary">edit_calendar</span>
          <span id="setup-form-title">{subjectId ? "Edit Subject" : "Add New Subject"}</span>
        </h3>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            
            {/* Subject name */}
            <div className="md:col-span-5">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Subject Name</label>
              <input 
                type="text" 
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Advanced Calculus" 
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                required
              />
            </div>

            {/* Code and instructor metadata */}
            <div className="md:col-span-4">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Course Code • Instructor</label>
              <input 
                type="text" 
                value={meta}
                onChange={(e) => setMeta(e.target.value)}
                placeholder="e.g. MAT-402 • Prof. Aris" 
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none"
              />
            </div>

            {/* Min attendance target */}
            <div className="md:col-span-2">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Min Attendance %</label>
              <input 
                type="number" 
                min="50" 
                max="100" 
                value={minAttendance}
                onChange={(e) => setMinAttendance(e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                required
              />
            </div>

            {/* Weekly Frequency */}
            <div className="md:col-span-1">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Freq/Wk</label>
              <input 
                type="number" 
                min="1" 
                max="6" 
                value={weeklyFrequency}
                onChange={(e) => setWeeklyFrequency(e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                required
              />
            </div>

          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-4">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Paper Date</label>
              <input
                type="date"
                value={paperDate}
                onChange={(e) => setPaperDate(e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none"
              />
            </div>
            <div className="md:col-span-3">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Paper Time</label>
              <input
                type="time"
                value={paperTime}
                onChange={(e) => setPaperTime(e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none"
              />
            </div>
            <div className="md:col-span-5">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Paper Room</label>
              <input
                type="text"
                value={paperLocation}
                onChange={(e) => setPaperLocation(e.target.value)}
                placeholder="e.g. Hall 2"
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none"
              />
            </div>
          </div>

          {/* Schedule slots dynamic layout */}
          <div className="space-y-3 pt-2">
            <div className="flex justify-between items-center">
              <h4 className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Weekly Schedule Blocks</h4>
              <button 
                type="button" 
                onClick={addScheduleSlot}
                className="text-[11px] font-bold text-primary flex items-center gap-1 hover:underline"
              >
                <span className="material-symbols-outlined text-[16px]">add_circle</span> Add Slot
              </button>
            </div>

            <div className="space-y-2.5" id="setup-schedule-slots">
              {scheduleSlots.map((slot, index) => (
                <div key={index} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-surface-container-high/40 p-2.5 rounded-lg border border-outline-variant/10">
                  
                  {/* Select day */}
                  <div className="sm:col-span-3">
                    <select 
                      value={slot.day} 
                      onChange={(e) => updateScheduleSlot(index, 'day', e.target.value)}
                      className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded p-1.5 text-[11px] outline-none"
                    >
                      <option value="1">Monday</option>
                      <option value="2">Tuesday</option>
                      <option value="3">Wednesday</option>
                      <option value="4">Thursday</option>
                      <option value="5">Friday</option>
                      <option value="6">Saturday</option>
                      <option value="0">Sunday</option>
                    </select>
                  </div>

                  {/* Start time */}
                  <div className="sm:col-span-2">
                    <input 
                      type="time" 
                      value={slot.timeStart} 
                      onChange={(e) => updateScheduleSlot(index, 'timeStart', e.target.value)}
                      className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded p-1.5 text-[11px] font-mono outline-none"
                      required
                    />
                  </div>

                  {/* End time */}
                  <div className="sm:col-span-2">
                    <input 
                      type="time" 
                      value={slot.timeEnd} 
                      onChange={(e) => updateScheduleSlot(index, 'timeEnd', e.target.value)}
                      className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded p-1.5 text-[11px] font-mono outline-none"
                      required
                    />
                  </div>

                  {/* Lecture Type */}
                  <div className="sm:col-span-2">
                    <select 
                      value={slot.type} 
                      onChange={(e) => updateScheduleSlot(index, 'type', e.target.value)}
                      className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded p-1.5 text-[11px] outline-none"
                    >
                      <option value="LEC">Lecture</option>
                      <option value="LAB">Lab</option>
                      <option value="SEM">Seminar</option>
                    </select>
                  </div>

                  {/* Classroom Location */}
                  <div className="sm:col-span-2">
                    <input 
                      type="text" 
                      value={slot.location} 
                      placeholder="Room" 
                      onChange={(e) => updateScheduleSlot(index, 'location', e.target.value)}
                      className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded p-1.5 text-[11px] outline-none"
                    />
                  </div>

                  {/* Delete button */}
                  <div className="sm:col-span-1 text-center">
                    <button 
                      type="button" 
                      onClick={() => removeScheduleSlot(index)}
                      className="material-symbols-outlined text-status-critical text-[18px] hover:brightness-125 transition-all"
                    >
                      delete
                    </button>
                  </div>

                </div>
              ))}
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex gap-2 justify-end pt-4 border-t border-outline-variant/20">
            <button 
              type="button" 
              onClick={resetForm}
              className="px-4 py-2 border border-outline-variant/30 text-on-surface-variant font-bold text-[13px] rounded-lg hover:bg-surface-bright/10 active:scale-95 duration-200"
            >
              Clear Form
            </button>
            <button 
              type="submit" 
              id="setup-submit-btn"
              className="px-5 py-2 bg-primary text-on-primary font-bold text-[13px] rounded-lg hover:brightness-110 active:scale-95 duration-200"
            >
              {subjectId ? "Save Changes" : "Add Subject"}
            </button>
          </div>
        </form>
      </div>
      ) : (
        <div className="student-surface p-5 rounded-xl flex items-start gap-3">
          <span className="material-symbols-outlined text-primary">lock</span>
          <div>
            <h3 className="text-[14px] font-bold text-on-surface">Schedule editing is managed by admin</h3>
            <p className="text-[11px] text-on-surface-variant mt-1">
              Students can load and track the section schedule, but only admins can add, edit, import, or publish timetable changes.
            </p>
          </div>
        </div>
      )}

      {/* Curriculum Catalog List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-xl">list_alt</span>
            <h3 className="text-[20px] font-semibold text-on-surface">{isAdmin ? "Subject Catalog" : "Section Schedule"}</h3>
          </div>
          <span className="bg-surface-container-highest px-3 py-1 rounded-full text-[10px] font-bold text-on-surface-variant">
            {subjects.length} TOTAL
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-card-gap">
          {subjects.length === 0 ? (
            <p className="text-[11px] text-on-surface-variant py-8 col-span-full text-center">
              {isAdmin ? "No subjects configured. Add a subject above to get started." : "No schedule loaded yet. Use Load Shared above."}
            </p>
          ) : (
            subjects.map(subj => {
              const stats = calculateSubjectStats(subj);
              let borderClass = "border-l-status-safe";
              if (stats.status === "Warning") borderClass = "border-l-status-warning";
              else if (stats.status === "Critical") borderClass = "border-l-status-critical";
              else if (stats.status === "Drop Risk") borderClass = "border-l-status-drop";

              const scheduleSummary = (subj.schedule || []).map(s => {
                const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
                return `${days[s.day]} (${formatTime12Hour(s.timeStart)})`;
              }).join(", ");
              const paperSummary = subj.paperDate
                ? `Paper: ${new Date(`${subj.paperDate}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}${subj.paperTime ? ` at ${formatTime12Hour(subj.paperTime)}` : ""}${subj.paperLocation ? ` - ${subj.paperLocation}` : ""}`
                : "";

              return (
                <div 
                  key={subj.id} 
                  className={`student-surface p-5 rounded-xl border-l-4 ${borderClass} flex justify-between items-center group hover:bg-surface-container-high transition-all duration-200`}
                >
                  <div className="space-y-1 overflow-hidden">
                    <h4 className="font-bold text-[13px] text-on-surface truncate">{subj.name}</h4>
                    <div className="flex flex-col gap-1 mt-1 text-[11px] text-on-surface-variant">
                      <span>{subj.code} • {subj.instructor}</span>
                      <span 
                        className="font-mono text-[10px] text-primary truncate max-w-[220px]" 
                        title={scheduleSummary}
                      >
                        {scheduleSummary || 'No Scheduled Times'}
                      </span>
                      {paperSummary && (
                        <span className="text-[10px] text-status-warning font-medium">
                          {paperSummary}
                        </span>
                      )}
                    </div>
                  </div>
                  
                  {isAdmin && (
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button 
                      onClick={() => editSubject(subj)} 
                      className="p-1.5 hover:bg-surface-bright/20 rounded text-on-surface-variant transition-colors"
                      title="Edit"
                    >
                      <span className="material-symbols-outlined text-lg">edit</span>
                    </button>
                    <button 
                      onClick={() => handleDelete(subj.id)} 
                      className="p-1.5 hover:bg-status-critical/15 rounded text-status-critical transition-colors"
                      title="Delete"
                    >
                      <span className="material-symbols-outlined text-lg">delete</span>
                    </button>
                  </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
