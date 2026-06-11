import React, { useState, useRef } from 'react';
import { calculateGlobalAttendance } from '../utils/attendanceHelpers';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';

export default function ProfileSettings({ 
  subjects, 
  onExportJSON, 
  onImportJSON, 
  onClearDatabase,
  user,
  userProfile,
  isAdmin,
  onCreateManagedStudent,
  groqApiKey,
  groqKeySource,
  groqConfigStatus,
  onSaveSharedGroqKey,
  onSaveSessionGroqKey,
  onClearSessionGroqKey,
  onSignInTrigger
}) {
  const [studentForm, setStudentForm] = useState({
    name: "",
    rollNo: "",
    department: "",
    semester: "",
    section: "",
    email: "",
    password: ""
  });
  const [isCreatingStudent, setIsCreatingStudent] = useState(false);
  const [sharedGroqKey, setSharedGroqKey] = useState("");
  const [isSavingGroqKey, setIsSavingGroqKey] = useState(false);
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const files = e.target.files;
    if (files.length === 0) return;
    const reader = new FileReader();
    reader.onload = function(evt) {
      try {
        const parsed = JSON.parse(evt.target.result);
        if (parsed.subjects && Array.isArray(parsed.subjects)) {
          onImportJSON(parsed);
          alert("Database records successfully restored!");
        } else {
          alert("Error: Missing subjects lists arrays.");
        }
      } catch (err) {
        alert("Failure loading JSON configuration file: " + err.message);
      }
    };
    reader.readAsText(files[0]);
  };

  const updateStudentForm = (field, value) => {
    setStudentForm(prev => ({ ...prev, [field]: value }));
  };

  const handleCreateStudent = async (e) => {
    e.preventDefault();
    setIsCreatingStudent(true);

    try {
      await onCreateManagedStudent(studentForm);
      alert("Student account created and linked to section schedule.");
      setStudentForm({
        name: "",
        rollNo: "",
        department: "",
        semester: "",
        section: "",
        email: "",
        password: ""
      });
    } catch (err) {
      alert(err.message);
    } finally {
      setIsCreatingStudent(false);
    }
  };

  const handleSaveGroqKey = async (e) => {
    e.preventDefault();
    setIsSavingGroqKey(true);

    try {
      await onSaveSessionGroqKey(sharedGroqKey);
      setSharedGroqKey("");
      alert("AI key tested and added for this login session. You can use AI now.");
    } catch (err) {
      const details = [err.code, err.message].filter(Boolean).join(": ");
      alert(details || "Could not save the shared AI key.");
    } finally {
      setIsSavingGroqKey(false);
    }
  };

  const globalRate = calculateGlobalAttendance(subjects);
  let standingText = "Safe Zone";
  let standingColor = "text-status-safe";
  if (globalRate < 65) {
    standingText = "De-enrollment Alert";
    standingColor = "text-status-drop";
  } else if (globalRate < 70) {
    standingText = "Critical Risk";
    standingColor = "text-status-critical";
  } else if (globalRate < 75) {
    standingText = "Warning Zone";
    standingColor = "text-status-warning";
  }

  const getGroqStatusLabel = () => {
    if (groqConfigStatus?.pendingWrites) return "SYNCING";
    if (groqConfigStatus?.fromCache) return "CACHE KEY";
    if (groqKeySource === "session") return "SESSION ACTIVE";
    if (groqKeySource === "shared") return "SERVER SAVED";
    if (groqKeySource === "shared-cache") return "CACHE KEY";
    if (groqKeySource === "build") return "ENV FALLBACK";
    return "NO KEY";
  };

  const getGroqStatusClass = () => {
    if (groqKeySource === "session" || (groqKeySource === "shared" && !groqConfigStatus?.fromCache && !groqConfigStatus?.pendingWrites)) {
      return "text-status-safe bg-status-safe/10 border-status-safe/30";
    }
    if (groqKeySource === "missing") {
      return "text-status-critical bg-status-critical/10 border-status-critical/30";
    }
    return "text-status-warning bg-status-warning/10 border-status-warning/30";
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Title Header */}
      <div>
        <h2 className="text-[32px] font-bold text-on-surface">Profile & Settings</h2>
        <p className="text-on-surface-variant text-[13px] mt-1">Manage your account, backups, and AI connection.</p>
      </div>

      {/* Grid panels */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Database Operations */}
        <div className="student-surface p-6 rounded-xl space-y-4">
          <h3 className="text-[20px] font-semibold text-primary flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">database</span>
            {isAdmin ? "Database Operations" : "My Data"}
          </h3>
          <p className="text-[11px] text-on-surface-variant leading-relaxed">
            {isAdmin
              ? "Export subjects and attendance logs, or restore a previous backup."
              : "Download your own attendance backup. Schedule changes are handled by admin."}
          </p>
          
          <div className={`grid ${isAdmin ? "grid-cols-2" : "grid-cols-1"} gap-3 pt-2`}>
            <button 
              onClick={onExportJSON}
              className="flex items-center justify-center gap-2 py-3 bg-surface-container border border-outline-variant/30 rounded-lg text-on-surface hover:bg-surface-bright/20 transition-all font-bold text-[13px]"
            >
              <span className="material-symbols-outlined text-[18px]">download</span> Export JSON
            </button>
            {isAdmin && (
              <button 
                onClick={() => fileInputRef.current && fileInputRef.current.click()}
                className="flex items-center justify-center gap-2 py-3 bg-surface-container border border-outline-variant/30 rounded-lg text-on-surface hover:bg-surface-bright/20 transition-all font-bold text-[13px]"
              >
                <span className="material-symbols-outlined text-[18px]">upload</span> Import JSON
              </button>
            )}
          </div>
          
          <input 
            type="file" 
            ref={fileInputRef}
            className="hidden" 
            accept=".json" 
            onChange={handleFileChange}
          />

          {isAdmin && (
            <button 
              onClick={() => {
                if (window.confirm("Clear all attendance records? This action cannot be undone.")) {
                  onClearDatabase();
                  alert("Database state cleared!");
                }
              }}
              className="w-full py-2.5 bg-status-critical/10 border border-status-critical/30 text-status-critical rounded-lg text-[10px] font-bold hover:bg-status-critical/20 transition-all uppercase tracking-wider"
            >
              Clear All Data
            </button>
          )}
        </div>

      </div>

      {isAdmin && (
        <section className="student-surface p-6 rounded-xl space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-[20px] font-semibold text-primary flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">key</span>
                AI Key for This Login
              </h3>
              <p className="text-[11px] text-on-surface-variant mt-1">
                Paste your Groq API key after login. It stays only for this browser session.
              </p>
            </div>
            <span className={`text-[10px] border px-2.5 py-1 rounded-full font-bold ${getGroqStatusClass()}`}>
              {getGroqStatusLabel()}
            </span>
          </div>

          <form onSubmit={handleSaveGroqKey} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-9">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Groq API Key</label>
              <input
                type="password"
                value={sharedGroqKey}
                onChange={(e) => setSharedGroqKey(e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] outline-none"
                placeholder={groqKeySource === "session" ? "Session key is active" : "gsk_..."}
                autoComplete="off"
                required
              />
            </div>
            <div className="md:col-span-3 flex items-end gap-2">
              <button
                type="submit"
                disabled={isSavingGroqKey}
                className="flex-1 bg-primary text-on-primary px-4 py-2.5 rounded-lg text-[12px] font-bold hover:brightness-110 active:scale-95 transition-all disabled:opacity-60 flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[17px]">save</span>
                {isSavingGroqKey ? "Testing..." : "Use Key"}
              </button>
              {groqKeySource === "session" && (
                <button
                  type="button"
                  onClick={onClearSessionGroqKey}
                  className="bg-status-critical/10 text-status-critical border border-status-critical/30 px-3 py-2.5 rounded-lg text-[12px] font-bold hover:bg-status-critical/20 active:scale-95 transition-all flex items-center justify-center"
                  title="Clear session AI key"
                >
                  <span className="material-symbols-outlined text-[17px]">close</span>
                </button>
              )}
            </div>
          </form>

          <p className="text-[10px] text-on-surface-variant leading-relaxed">
            {groqKeySource === "session"
              ? "This key was tested by Groq and is active for this session only."
              : "AI will stay disconnected until you add a valid Groq key for this login."}
          </p>
        </section>
      )}

      {isAdmin && (
        <section className="student-surface p-6 rounded-xl space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-[20px] font-semibold text-primary flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">admin_panel_settings</span>
                Admin: Add Student
              </h3>
              <p className="text-[11px] text-on-surface-variant mt-1">
                Create a student account and assign it to a department, semester, and section.
              </p>
            </div>
            <span className="text-[10px] text-status-safe bg-status-safe/10 border border-status-safe/30 px-2.5 py-1 rounded-full font-bold">
              ADMIN
            </span>
          </div>

          <form onSubmit={handleCreateStudent} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Student Name</label>
              <input
                type="text"
                value={studentForm.name}
                onChange={(e) => updateStudentForm("name", e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] outline-none"
                placeholder="e.g. Ali Khan"
                required
              />
            </div>
            <div className="md:col-span-3">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Roll No</label>
              <input
                type="text"
                value={studentForm.rollNo}
                onChange={(e) => updateStudentForm("rollNo", e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] outline-none"
                placeholder="e.g. 2024-CS-01"
                required
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Department</label>
              <input
                type="text"
                value={studentForm.department}
                onChange={(e) => updateStudentForm("department", e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] outline-none"
                placeholder="CS"
                required
              />
            </div>
            <div className="md:col-span-3">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Semester</label>
              <input
                type="text"
                value={studentForm.semester}
                onChange={(e) => updateStudentForm("semester", e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] outline-none"
                placeholder="Spring 2026"
                required
              />
            </div>
            <div className="md:col-span-3">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Section</label>
              <input
                type="text"
                value={studentForm.section}
                onChange={(e) => updateStudentForm("section", e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] outline-none"
                placeholder="B"
                required
              />
            </div>
            <div className="md:col-span-5">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Email</label>
              <input
                type="email"
                value={studentForm.email}
                onChange={(e) => updateStudentForm("email", e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] outline-none"
                placeholder="student@example.com"
                required
              />
            </div>
            <div className="md:col-span-4">
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Password</label>
              <input
                type="password"
                minLength="6"
                value={studentForm.password}
                onChange={(e) => updateStudentForm("password", e.target.value)}
                className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg p-2.5 text-[13px] outline-none"
                placeholder="Minimum 6 characters"
                required
              />
            </div>
            <div className="md:col-span-3 flex items-end">
              <button
                type="submit"
                disabled={isCreatingStudent}
                className="w-full bg-primary text-on-primary px-4 py-2.5 rounded-lg text-[12px] font-bold hover:brightness-110 active:scale-95 transition-all disabled:opacity-60 flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[17px]">person_add</span>
                {isCreatingStudent ? "Creating..." : "Add Student"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* User profile card with cloud integration details */}
      <div className="student-surface p-6 rounded-xl space-y-4 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="h-16 w-16 rounded-full bg-gradient-to-tr from-ai-glow to-primary flex items-center justify-center text-white font-bold text-[24px] shadow-xl shadow-purple-500/10 shrink-0">
            {user ? user.email.substring(0, 2).toUpperCase() : "MA"}
          </div>
          <div className="text-center sm:text-left">
            <h3 className="text-[20px] font-semibold text-on-surface">
              {userProfile?.name || user?.displayName || user?.email || "Student"}
            </h3>
            {userProfile?.rollNo && (
              <p className="text-[11px] text-primary font-semibold mt-0.5">
                Roll No: {userProfile.rollNo}
              </p>
            )}
            <p className="text-[11px] text-on-surface-variant">
              Attendance Track • Academic Standing: <span className={`${standingColor} font-bold`}>{standingText}</span>
            </p>
            {userProfile && (
              <p className="text-[11px] text-on-surface-variant mt-1">
                {userProfile.department} • {userProfile.semester} • Section {userProfile.section}
              </p>
            )}
            <p className="text-[11px] text-on-surface-variant mt-1">
              Cloud Status: {user ? (
                <span className="text-status-safe font-bold">Authenticated & Synced (Cloud DB)</span>
              ) : (
                <span className="text-on-surface-variant font-medium">Local Storage Mode</span>
              )}
            </p>
          </div>
        </div>

        <div className="w-full sm:w-auto shrink-0">
          {user ? (
            <button 
              onClick={() => signOut(auth)}
              className="w-full sm:w-auto px-5 py-2.5 bg-status-critical/10 border border-status-critical/30 text-status-critical rounded-xl text-[12px] font-bold hover:bg-status-critical/20 transition-all flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">logout</span>
              Sign Out from Cloud
            </button>
          ) : (
            <button 
              onClick={onSignInTrigger}
              className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-ai-glow to-primary text-white font-bold rounded-xl text-[12px] hover:brightness-110 active:scale-95 duration-200 transition-all shadow-lg shadow-purple-500/25 flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]" style={{ fontVariationSettings: "'FILL' 1" }}>cloud_upload</span>
              Sync Cloud Backup
            </button>
          )}
        </div>
      </div>

    </div>
  );
}
