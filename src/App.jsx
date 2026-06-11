import React, { useState, useEffect, useRef } from 'react';
import html2pdf from 'html2pdf.js';

// Import custom React components
import Dashboard from './components/Dashboard';
import DailyAttendance from './components/DailyAttendance';
import CalendarView from './components/CalendarView';
import RecoveryLab from './components/RecoveryLab';
import SemesterSetup from './components/SemesterSetup';
import ProfileSettings from './components/ProfileSettings';
import GroqChat from './components/GroqChat';
import AuthModal from './components/AuthModal';
import NextClassReminder from './components/NextClassReminder';

// Import Firebase
import { auth, db, firebaseConfig } from './firebase';
import { deleteApp, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, onAuthStateChanged, signOut, updateProfile } from 'firebase/auth';
import { doc, getDoc, getDocFromServer, setDoc, onSnapshot } from 'firebase/firestore';

import { 
  calculateRecoveryTarget,
  calculateSubjectStats, 
  calculateGlobalAttendance 
} from './utils/attendanceHelpers';
import { buildAcademicTimeline } from './utils/academicCalendar';

const ADMIN_EMAILS = ["arhammmabbas@gmail.com"];
const APP_GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY || "";
const SESSION_GROQ_KEY = "my_attendance_session_groq_key";

const normalizeSectionKey = (department, semester, section) => {
  return `${department}_${semester}_${section}`
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
};

export default function App() {
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [userDataReady, setUserDataReady] = useState(false);
  const [authGateMessage, setAuthGateMessage] = useState("");
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [subjects, setSubjects] = useState([]);
  const [academicCalendar, setAcademicCalendar] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [dismissedNotificationIds, setDismissedNotificationIds] = useState([]);
  const [activeTab, setActiveTab] = useState("#dashboard");
  const [selectedRecoverySubjectId, setSelectedRecoverySubjectId] = useState("");
  
  // Sidebar chat state
  const [isChatOpen, setIsChatOpen] = useState(false);
  
  // Notification menu state
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  
  // Shared AI key. Env key stays as a fallback until an admin saves one in Firestore.
  const [groqApiKey, setGroqApiKey] = useState(APP_GROQ_API_KEY);
  const [sessionGroqApiKey, setSessionGroqApiKey] = useState(() => {
    try {
      return sessionStorage.getItem(SESSION_GROQ_KEY) || "";
    } catch {
      return "";
    }
  });
  const [groqKeySource, setGroqKeySource] = useState(APP_GROQ_API_KEY ? "build" : "missing");
  const [groqConfigStatus, setGroqConfigStatus] = useState({
    fromCache: false,
    pendingWrites: false,
    updatedAt: ""
  });

  const fileInputRef = useRef(null);
  const notifDropdownRef = useRef(null);
  const isAdmin = Boolean(user?.email && ADMIN_EMAILS.includes(user.email.toLowerCase()));
  const activeGroqApiKey = sessionGroqApiKey;
  const activeGroqKeySource = sessionGroqApiKey ? "session" : "missing";

  const stripHistoryForTemplate = (subjectList) => {
    return subjectList.map(({ history, ...subject }) => ({
      ...subject,
      schedule: Array.isArray(subject.schedule) ? subject.schedule : []
    }));
  };

  const mergeTemplateWithHistory = (templateSubjects, currentSubjects) => {
    return templateSubjects.map((template, index) => {
      const existing = currentSubjects.find(subject => 
        subject.id === template.id ||
        (subject.code && template.code && subject.code === template.code) ||
        (subject.name && template.name && subject.name === template.name)
      );

      return {
        ...template,
        id: template.id || `shared_${index}`,
        history: existing?.history || []
      };
    });
  };

  const syncSharedScheduleForUser = async (uid, data) => {
    const key = data.sharedScheduleKey || data.profile?.sharedScheduleKey;
    if (!key) return;

    const sharedDocRef = doc(db, "sharedSchedules", key);
    const sharedSnap = await getDoc(sharedDocRef);
    if (!sharedSnap.exists()) return;

    const templateSubjects = sharedSnap.data().subjects || [];
    const sharedAcademicCalendar = sharedSnap.data().academicCalendar || {};
    const mergedSubjects = mergeTemplateWithHistory(templateSubjects, data.subjects || []);
    const currentTemplate = JSON.stringify(stripHistoryForTemplate(data.subjects || []));
    const nextTemplate = JSON.stringify(stripHistoryForTemplate(mergedSubjects));
    const currentCalendar = JSON.stringify(data.academicCalendar || {});
    const nextCalendar = JSON.stringify(sharedAcademicCalendar);

    if (currentTemplate !== nextTemplate || currentCalendar !== nextCalendar) {
      await setDoc(doc(db, "users", uid), {
        subjects: mergedSubjects,
        academicCalendar: sharedAcademicCalendar
      }, { merge: true });
      return {
        subjects: mergedSubjects,
        academicCalendar: sharedAcademicCalendar
      };
    }

    return null;
  };

  // Auth state listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        setUserDataReady(false);
        // Real-time Firestore sync for the authenticated user
        const userDocRef = doc(db, "users", currentUser.uid);
        const unsubFirestore = onSnapshot(userDocRef, async (docSnap) => {
          const adminPatch = ADMIN_EMAILS.includes(currentUser.email?.toLowerCase()) ? { role: "admin" } : {};
          if (docSnap.exists()) {
            const data = docSnap.data();
            setAuthGateMessage("");
            setUserProfile(data.profile || null);
            if (Object.keys(adminPatch).length > 0 && data.role !== "admin") {
              setDoc(userDocRef, adminPatch, { merge: true });
            }
            try {
              const syncedSchedule = await syncSharedScheduleForUser(currentUser.uid, data);
              setSubjects(syncedSchedule?.subjects || data.subjects || []);
              setAcademicCalendar(syncedSchedule?.academicCalendar || data.academicCalendar || {});
            } catch (err) {
              console.error("Shared schedule sync failed:", err);
              setSubjects(data.subjects || []);
              setAcademicCalendar(data.academicCalendar || {});
            } finally {
              setUserDataReady(true);
            }
          } else {
            if (Object.keys(adminPatch).length === 0) {
              setAuthGateMessage("This account is not registered in the portal. Please ask the admin to add you first.");
              setUserDataReady(true);
              signOut(auth);
              return;
            }
            // First-time user: start with empty data
            setAuthGateMessage("");
            setSubjects([]);
            setAcademicCalendar({});
            setUserProfile(null);
            setDoc(userDocRef, { subjects: [], academicCalendar: {}, ...adminPatch }, { merge: true });
            setUserDataReady(true);
          }
        });
        return () => unsubFirestore();
      } else {
        setUserDataReady(false);
        setUserProfile(null);
        // If logged out, fallback to local storage
        const stored = localStorage.getItem("midnight_scholar_data");
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            setSubjects(parsed.subjects || []);
            setAcademicCalendar(parsed.academicCalendar || {});
          } catch (err) {
            console.error("Failed to parse stored database.", err);
            initializeEmptyState();
          }
        } else {
          initializeEmptyState();
        }
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setGroqApiKey(APP_GROQ_API_KEY);
      setGroqKeySource(APP_GROQ_API_KEY ? "build" : "missing");
      setGroqConfigStatus({ fromCache: false, pendingWrites: false, updatedAt: "" });
      return undefined;
    }

    const configRef = doc(db, "appConfig", "groq");
    const unsubscribe = onSnapshot(
      configRef,
      { includeMetadataChanges: true },
      (snapshot) => {
        const sharedKey = snapshot.exists() ? String(snapshot.data().apiKey || "").trim() : "";
        setGroqApiKey(sharedKey || APP_GROQ_API_KEY);
        setGroqKeySource(sharedKey ? (snapshot.metadata.fromCache ? "shared-cache" : "shared") : APP_GROQ_API_KEY ? "build" : "missing");
        setGroqConfigStatus({
          fromCache: snapshot.metadata.fromCache,
          pendingWrites: snapshot.metadata.hasPendingWrites,
          updatedAt: snapshot.exists() ? String(snapshot.data().updatedAt || "") : ""
        });
      },
      (err) => {
        console.error("Groq config sync failed:", err);
        setGroqApiKey(APP_GROQ_API_KEY);
        setGroqKeySource(APP_GROQ_API_KEY ? "build" : "missing");
        setGroqConfigStatus({ fromCache: false, pendingWrites: false, updatedAt: "" });
      }
    );

    return () => unsubscribe();
  }, [authReady, user]);

  // Close notifications if clicking outside
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(e.target)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener("click", handleOutsideClick);
    return () => document.removeEventListener("click", handleOutsideClick);
  }, []);

  // Hash Router Listener
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash || "#dashboard";
      setActiveTab(hash);
    };

    window.addEventListener("hashchange", handleHashChange);
    handleHashChange(); // Run once on load

    return () => {
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, []);

  // Reactive warnings compilation
  useEffect(() => {
    let warnings = [];
    subjects.forEach(subj => {
      const stats = calculateSubjectStats(subj);
      if (stats.attendanceRate < 65) {
        warnings.push({ 
          id: `notif_${subj.id}_drop_${stats.attendanceRate}`, 
          text: `Emergency: ${subj.name} is at drop risk (${stats.attendanceRate}%).`, 
          type: "drop" 
        });
      } else if (stats.attendanceRate < 70) {
        warnings.push({ 
          id: `notif_${subj.id}_critical_${stats.attendanceRate}`, 
          text: `Critical limit warning: ${subj.name} has dropped below safety limits (${stats.attendanceRate}%).`, 
          type: "critical" 
        });
      }
    });
    setNotifications(warnings.filter(w => !dismissedNotificationIds.includes(w.id)));
  }, [subjects, dismissedNotificationIds]);

  const initializeEmptyState = () => {
    setSubjects([]);
    setAcademicCalendar({});
    localStorage.setItem("midnight_scholar_data", JSON.stringify({ subjects: [], academicCalendar: {} }));
  };

  // Central persistence driver
  const persistSubjects = async (updatedSubjects, calendarOverride = academicCalendar) => {
    setSubjects(updatedSubjects);
    if (user) {
      try {
        const userDocRef = doc(db, "users", user.uid);
        await setDoc(userDocRef, { subjects: updatedSubjects }, { merge: true });
      } catch (err) {
        console.error("Firestore sync failed:", err);
      }
    } else {
      localStorage.setItem("midnight_scholar_data", JSON.stringify({
        subjects: updatedSubjects,
        academicCalendar: calendarOverride
      }));
    }
  };

  const persistAcademicCalendar = async (updatedAcademicCalendar) => {
    setAcademicCalendar(updatedAcademicCalendar);
    if (user) {
      try {
        await setDoc(doc(db, "users", user.uid), { academicCalendar: updatedAcademicCalendar }, { merge: true });
      } catch (err) {
        console.error("Academic calendar sync failed:", err);
      }
    } else {
      localStorage.setItem("midnight_scholar_data", JSON.stringify({
        subjects,
        academicCalendar: updatedAcademicCalendar
      }));
    }
  };

  const navigateTo = (hash) => {
    window.location.hash = hash;
    setActiveTab(hash);
  };

  // State log triggers
  const handleLogSession = (subjectId, dateStr, status) => {
    const updated = subjects.map(subj => {
      if (subj.id === subjectId) {
        const historyCopy = [...(subj.history || [])];
        const existingIdx = historyCopy.findIndex(h => h.date === dateStr);
        if (existingIdx !== -1) {
          historyCopy[existingIdx].status = status;
        } else {
          historyCopy.push({ date: dateStr, status });
        }
        return { ...subj, history: historyCopy };
      }
      return subj;
    });

    persistSubjects(updated);
  };

  // Form setups save subject
  const handleSaveSubject = (subjPayload) => {
    if (!isAdmin) {
      alert("Only admins can add or edit section subjects.");
      return;
    }

    let updated = [];
    const exists = subjects.some(s => s.id === subjPayload.id);
    if (exists) {
      updated = subjects.map(s => {
        if (s.id === subjPayload.id) {
          return {
            ...s,
            ...subjPayload,
            schedule: subjPayload.schedule
          };
        }
        return s;
      });
    } else {
      updated = [
        ...subjects,
        {
          ...subjPayload,
          history: [] // blank history for brand new subject
        }
      ];
    }

    persistSubjects(updated);
  };

  const handleImportScheduleSubjects = (importedSubjects) => {
    if (!isAdmin) {
      alert("Only admins can import or change section schedules.");
      return;
    }

    const normalizedSubjects = importedSubjects.map((subj, index) => ({
      ...subj,
      id: subj.id || `sub_${Date.now()}_${index}`,
      name: subj.name || "Imported Subject",
      code: subj.code || "SUB",
      instructor: subj.instructor || "Staff",
      minAttendance: parseInt(subj.minAttendance) || 75,
      weeklyFrequency: parseInt(subj.weeklyFrequency) || (subj.schedule || []).length || 1,
      schedule: Array.isArray(subj.schedule) ? subj.schedule : [],
      history: []
    }));

    persistSubjects([...subjects, ...normalizedSubjects]);
  };

  const handlePublishSharedSchedule = async (department, semester, section) => {
    if (!user) {
      throw new Error("Sign in first to publish a shared schedule.");
    }
    if (!isAdmin) {
      throw new Error("Only an admin can publish or change a section schedule.");
    }
    if (subjects.length === 0) {
      throw new Error("Add or import a schedule before publishing.");
    }

    const scheduleKey = normalizeSectionKey(department, semester, section);
    if (!scheduleKey) {
      throw new Error("Enter department, semester, and section first.");
    }

    const sharedDocRef = doc(db, "sharedSchedules", scheduleKey);
    await setDoc(sharedDocRef, {
      department: department.trim(),
      semester: semester.trim(),
      section: section.trim(),
      subjects: stripHistoryForTemplate(subjects),
      academicCalendar,
      updatedAt: new Date().toISOString(),
      updatedBy: user.uid
    }, { merge: true });
  };

  const handleLoadSharedSchedule = async (department, semester, section) => {
    const scheduleKey = normalizeSectionKey(department, semester, section);
    if (!scheduleKey) {
      throw new Error("Enter department, semester, and section first.");
    }

    const sharedDocRef = doc(db, "sharedSchedules", scheduleKey);
    const snapshot = await getDoc(sharedDocRef);
    if (!snapshot.exists()) {
      throw new Error("No shared schedule found for this semester and section.");
    }

    const data = snapshot.data();
    const sharedAcademicCalendar = data.academicCalendar || {};
    const sharedSubjects = (data.subjects || []).map((subj, index) => ({
      ...subj,
      id: subj.id || `shared_${scheduleKey}_${index}`,
      history: []
    }));

    setSubjects(sharedSubjects);
    setAcademicCalendar(sharedAcademicCalendar);
    if (user) {
      await setDoc(doc(db, "users", user.uid), {
        subjects: sharedSubjects,
        academicCalendar: sharedAcademicCalendar
      }, { merge: true });
    } else {
      localStorage.setItem("midnight_scholar_data", JSON.stringify({
        subjects: sharedSubjects,
        academicCalendar: sharedAcademicCalendar
      }));
    }
  };

  const createSharedScheduleLink = (department, semester, section) => {
    const url = new URL(window.location.href);
    url.hash = "#setup";
    url.searchParams.set("department", department.trim());
    url.searchParams.set("semester", semester.trim());
    url.searchParams.set("section", section.trim());
    return url.toString();
  };

  const handleCreateManagedStudent = async ({ name, rollNo, department, semester, section, email, password }) => {
    if (!isAdmin) {
      throw new Error("Only an admin can add students.");
    }

    const cleanDepartment = department.trim();
    const cleanSemester = semester.trim();
    const cleanSection = section.trim();
    const cleanRollNo = rollNo.trim();
    const sharedScheduleKey = normalizeSectionKey(cleanDepartment, cleanSemester, cleanSection);

    if (!name.trim() || !cleanRollNo || !cleanDepartment || !cleanSemester || !cleanSection || !email.trim() || !password) {
      throw new Error("Fill all student fields first.");
    }

    const secondaryApp = initializeApp(firebaseConfig, `student-create-${Date.now()}`);
    try {
      const secondaryAuth = getAuth(secondaryApp);
      const credential = await createUserWithEmailAndPassword(secondaryAuth, email.trim(), password);
      await updateProfile(credential.user, { displayName: name.trim() });
      await setDoc(doc(db, "users", credential.user.uid), {
        role: "student",
        subjects: [],
        sharedScheduleKey,
        profile: {
          name: name.trim(),
          rollNo: cleanRollNo,
          email: email.trim(),
          department: cleanDepartment,
          semester: cleanSemester,
          section: cleanSection,
          sharedScheduleKey
        },
        createdBy: user.uid,
        createdAt: new Date().toISOString()
      }, { merge: true });
      await signOut(secondaryAuth);
    } finally {
      await deleteApp(secondaryApp);
    }
  };

  const handleSaveSharedGroqKey = async (apiKey) => {
    if (!isAdmin) {
      throw new Error("Only admins can update the shared AI key.");
    }

    const cleanKey = apiKey.trim();
    if (!cleanKey.startsWith("gsk_")) {
      throw new Error("Please enter a valid Groq API key.");
    }

    const configRef = doc(db, "appConfig", "groq");
    const saveAndVerifyPromise = (async () => {
      await setDoc(configRef, {
      apiKey: cleanKey,
      updatedAt: new Date().toISOString(),
      updatedBy: user.uid,
      updatedByEmail: user.email
      }, { merge: true });

      const verifiedSnap = await getDocFromServer(configRef);
      const verifiedKey = verifiedSnap.exists() ? String(verifiedSnap.data().apiKey || "").trim() : "";
      if (verifiedKey !== cleanKey) {
        throw new Error("Firebase did not confirm the new key. Please check Firestore rules and try again.");
      }

      setGroqApiKey(cleanKey);
      setGroqKeySource("shared");
      setGroqConfigStatus({
        fromCache: false,
        pendingWrites: false,
        updatedAt: String(verifiedSnap.data().updatedAt || "")
      });
    })();

    const timeoutPromise = new Promise((_, reject) => {
      window.setTimeout(() => {
        reject(new Error("Firebase did not confirm the save in time. Check internet, Firestore rules, then try again."));
      }, 15000);
    });

    return Promise.race([saveAndVerifyPromise, timeoutPromise]);
  };

  const handleSaveSessionGroqKey = async (apiKey) => {
    const cleanKey = apiKey.trim();
    if (!cleanKey.startsWith("gsk_")) {
      throw new Error("Please enter a valid Groq API key.");
    }

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${cleanKey}`
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        temperature: 0,
        max_tokens: 8,
        messages: [
          { role: "user", content: "Reply OK only." }
        ]
      })
    });

    if (!response.ok) {
      const err = await response.json().catch(() => null);
      throw new Error(err?.error?.message || "Groq rejected this API key.");
    }

    sessionStorage.setItem(SESSION_GROQ_KEY, cleanKey);
    setSessionGroqApiKey(cleanKey);
  };

  const handleClearSessionGroqKey = () => {
    sessionStorage.removeItem(SESSION_GROQ_KEY);
    setSessionGroqApiKey("");
  };

  const handleSaveAcademicCalendar = (nextAcademicCalendar) => {
    if (!isAdmin) {
      alert("Only admins can change the section exam timeline.");
      return;
    }

    if (nextAcademicCalendar.teachingStartDate && !buildAcademicTimeline(nextAcademicCalendar)) {
      alert("Please enter a valid teaching start date.");
      return;
    }

    persistAcademicCalendar(nextAcademicCalendar);
    alert("Exam timeline saved.");
  };

  // Setup delete subject
  const handleDeleteSubject = (id) => {
    if (!isAdmin) {
      alert("Only admins can delete section subjects.");
      return;
    }

    const updated = subjects.filter(s => s.id !== id);
    persistSubjects(updated);
  };

  // Clear all records
  const handleClearDatabase = () => {
    if (!isAdmin) {
      alert("Only admins can clear the subject database.");
      return;
    }

    persistSubjects([]);
  };

  // JSON operations
  const handleExportJSON = () => {
    const dataStr = JSON.stringify({ subjects, academicCalendar }, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `my_attendance_database_backup_${new Date().toISOString().split("T")[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = (parsedJSON) => {
    if (!isAdmin) {
      alert("Only admins can restore subject databases.");
      return;
    }

    const importedSubjects = parsedJSON.subjects || [];
    if (parsedJSON.academicCalendar) {
      persistAcademicCalendar(parsedJSON.academicCalendar);
    }
    persistSubjects(importedSubjects, parsedJSON.academicCalendar || academicCalendar);
  };


  // PDF report builder
  const handleExportPDF = () => {
    const escapeHtml = (value) => String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

    const opt = {
      margin: 0.5,
      filename: `My_Attendance_Report_${new Date().toISOString().split("T")[0]}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, backgroundColor: '#0c1324', useCORS: true },
      jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' }
    };

    const element = document.createElement("div");
    element.className = "p-8 space-y-6";
    element.style.color = "#dce1fb";
    element.style.backgroundColor = "#0c1324";
    element.style.width = "750px";
    element.style.fontFamily = "'Inter', sans-serif";

    let subjectsHtml = "";
    let subjectBarsHtml = "";
    let safeCount = 0;
    let warningCount = 0;
    let criticalCount = 0;
    let dropCount = 0;
    let totalPresent = 0;
    let totalAbsent = 0;
    let totalLeave = 0;
    subjects.forEach(subj => {
      const stats = calculateSubjectStats(subj);
      let colorHex = "#10B981"; // Safe
      if (stats.status === "Warning") colorHex = "#F59E0B";
      else if (stats.status === "Critical") colorHex = "#EF4444";
      else if (stats.status === "Drop Risk") colorHex = "#7F1D1D";

      if (stats.status === "Safe") safeCount++;
      else if (stats.status === "Warning") warningCount++;
      else if (stats.status === "Critical") criticalCount++;
      else if (stats.status === "Drop Risk") dropCount++;
      totalPresent += stats.present;
      totalAbsent += stats.absent;
      totalLeave += stats.leave;

      const recoveryText = stats.attendanceRate >= subj.minAttendance
        ? `Can miss ${stats.skipAllowance}`
        : `Needs ${calculateRecoveryTarget(subj)}`;

      subjectsHtml += `
        <tr style="border-bottom: 0.5px solid rgba(140, 144, 159, 0.2);">
          <td style="padding: 12px 8px; font-size: 13px; font-weight: bold;">${escapeHtml(subj.name)} (${escapeHtml(subj.code)})</td>
          <td style="padding: 12px 8px; font-size: 12px; color: #c2c6d6;">${escapeHtml(subj.instructor)}</td>
          <td style="padding: 12px 8px; font-size: 13px; font-weight: bold; text-align: right; color: ${colorHex}">${stats.attendanceRate}%</td>
          <td style="padding: 12px 8px; font-size: 12px; color: #c2c6d6; text-align: right;">${stats.present}/${stats.totalClasses}</td>
          <td style="padding: 12px 8px; font-size: 11px; text-align: right; font-weight: bold; color: ${colorHex}">${escapeHtml(stats.status.toUpperCase())}</td>
          <td style="padding: 12px 8px; font-size: 11px; text-align: right; color: #c2c6d6;">${escapeHtml(recoveryText)}</td>
        </tr>
      `;

      subjectBarsHtml += `
        <div style="margin-bottom: 10px;">
          <div style="display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 4px;">
            <span style="font-weight: bold; color: #dce1fb;">${escapeHtml(subj.name)}</span>
            <span style="color: ${colorHex}; font-weight: bold;">${stats.attendanceRate}%</span>
          </div>
          <div style="height: 7px; background: #2e3447; border-radius: 999px; overflow: hidden;">
            <div style="height: 7px; width: ${Math.min(100, Math.max(0, stats.attendanceRate))}%; background: ${colorHex}; border-radius: 999px;"></div>
          </div>
        </div>
      `;
    });

    const globalRate = calculateGlobalAttendance(subjects);
    let standingText = "SAFE STANDING";
    let standingColor = "#10B981";
    if (globalRate < 65) {
      standingText = "DROP RISK ALERT";
      standingColor = "#7F1D1D";
    } else if (globalRate < 70) {
      standingText = "CRITICAL STANDING";
      standingColor = "#EF4444";
    } else if (globalRate < 75) {
      standingText = "WARNING STANDING";
      standingColor = "#F59E0B";
    }

    element.innerHTML = `
      <div style="border-bottom: 2.5px solid #adc6ff; padding-bottom: 12px; margin-bottom: 24px;">
        <h1 style="font-size: 26px; font-weight: bold; color: #adc6ff; margin: 0;">My Attendance</h1>
        <p style="font-size: 11px; color: #c2c6d6; margin: 4px 0 0 0; text-transform: uppercase; letter-spacing: 0.05em;">Academic Attendance Report</p>
      </div>
      
      <div style="display: flex; gap: 16px; margin-bottom: 16px;">
        <div style="flex: 1; background-color: #1E293B; padding: 16px; border-radius: 8px; border: 0.5px solid rgba(140, 144, 159, 0.3);">
          <h3 style="font-size: 10px; color: #c2c6d6; margin: 0 0 8px 0; text-transform: uppercase;">Overall Attendance Rate</h3>
          <p style="font-size: 32px; font-weight: bold; color: #adc6ff; margin: 0;">${globalRate}%</p>
        </div>
        <div style="flex: 1; background-color: #1E293B; padding: 16px; border-radius: 8px; border: 0.5px solid rgba(140, 144, 159, 0.3);">
          <h3 style="font-size: 10px; color: #c2c6d6; margin: 0 0 8px 0; text-transform: uppercase;">Standing & Risk Zone</h3>
          <p style="font-size: 18px; font-weight: bold; color: ${standingColor}; margin: 8px 0 0 0;">${standingText}</p>
        </div>
      </div>

      <div style="display: flex; gap: 10px; margin-bottom: 24px;">
        <div style="flex: 1; background-color: #151b2d; padding: 10px; border-radius: 8px;">
          <p style="font-size: 10px; color: #c2c6d6; margin: 0;">Present</p>
          <p style="font-size: 20px; color: #10B981; font-weight: bold; margin: 4px 0 0;">${totalPresent}</p>
        </div>
        <div style="flex: 1; background-color: #151b2d; padding: 10px; border-radius: 8px;">
          <p style="font-size: 10px; color: #c2c6d6; margin: 0;">Absent</p>
          <p style="font-size: 20px; color: #EF4444; font-weight: bold; margin: 4px 0 0;">${totalAbsent}</p>
        </div>
        <div style="flex: 1; background-color: #151b2d; padding: 10px; border-radius: 8px;">
          <p style="font-size: 10px; color: #c2c6d6; margin: 0;">Leave</p>
          <p style="font-size: 20px; color: #F59E0B; font-weight: bold; margin: 4px 0 0;">${totalLeave}</p>
        </div>
        <div style="flex: 1; background-color: #151b2d; padding: 10px; border-radius: 8px;">
          <p style="font-size: 10px; color: #c2c6d6; margin: 0;">Risk Classes</p>
          <p style="font-size: 20px; color: #adc6ff; font-weight: bold; margin: 4px 0 0;">${warningCount + criticalCount + dropCount}</p>
        </div>
      </div>

      <h3 style="font-size: 14px; color: #adc6ff; margin: 0 0 12px 0; border-bottom: 1px solid rgba(140, 144, 159, 0.2); padding-bottom: 6px;">Subject Progress Graph</h3>
      <div style="background-color: #191f31; padding: 14px; border-radius: 8px; margin-bottom: 24px;">
        ${subjectBarsHtml || '<p style="font-size: 11px; color: #c2c6d6; margin: 0;">No subjects available.</p>'}
      </div>

      <h3 style="font-size: 14px; color: #adc6ff; margin: 0 0 12px 0; border-bottom: 1px solid rgba(140, 144, 159, 0.2); padding-bottom: 6px;">Subject Attendance Summary</h3>
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
        <thead>
          <tr style="border-bottom: 1px solid #adc6ff; text-align: left;">
            <th style="padding: 8px; font-size: 11px; color: #c2c6d6;">Subject</th>
            <th style="padding: 8px; font-size: 11px; color: #c2c6d6;">Instructor</th>
            <th style="padding: 8px; font-size: 11px; color: #c2c6d6; text-align: right;">Attendance %</th>
            <th style="padding: 8px; font-size: 11px; color: #c2c6d6; text-align: right;">Held Ratio</th>
            <th style="padding: 8px; font-size: 11px; color: #c2c6d6; text-align: right;">Zone Status</th>
            <th style="padding: 8px; font-size: 11px; color: #c2c6d6; text-align: right;">Recovery</th>
          </tr>
        </thead>
        <tbody>
          ${subjectsHtml}
        </tbody>
      </table>

      <div style="background-color: #191f31; padding: 16px; border-radius: 8px; border: 0.5px solid rgba(140, 144, 159, 0.2); margin-top: 32px;">
        <h4 style="margin: 0 0 6px 0; font-size: 12px; color: #adc6ff;">Zone Summary</h4>
        <p style="margin: 0; font-size: 11px; color: #c2c6d6; line-height: 1.4;">
          Safe: ${safeCount} • Warning: ${warningCount} • Critical: ${criticalCount} • Drop Risk: ${dropCount}. Use recovery counts above before planning future absences.
        </p>
      </div>

      <div style="text-align: center; font-size: 10px; color: #c2c6d6; border-top: 0.5px solid rgba(140, 144, 159, 0.3); padding-top: 12px; margin-top: 48px;">
        My Attendance AI Platform • Attendance Report
      </div>
    `;

    html2pdf().from(element).set(opt).save();
  };

  // Nav menus links mapping
  const navItems = [
    { label: "Dashboard", hash: "#dashboard", icon: "dashboard" },
    { label: "Daily Attendance", hash: "#attendance", icon: "rule" },
    { label: "Monthly Calendar", hash: "#calendar", icon: "calendar_month" },
    { label: "Recovery & Risk Lab", hash: "#recovery", icon: "biotech" },
    { label: isAdmin ? "Semester Setup" : "Schedule", hash: "#setup", icon: isAdmin ? "settings" : "calendar_view_week" },
    { label: "Profile & Settings", hash: "#profile", icon: "person" }
  ];

  // Helper trigger select from file
  const triggerImportFile = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleImportFileChange = (e) => {
    const files = e.target.files;
    if (files.length === 0) return;
    const reader = new FileReader();
    reader.onload = function(evt) {
      try {
        const parsed = JSON.parse(evt.target.result);
        if (parsed.subjects && Array.isArray(parsed.subjects)) {
          handleImportJSON(parsed);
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

  const studentName = userProfile?.name || user?.displayName || "";
  const studentRollNo = userProfile?.rollNo || "";

  if (!authReady || (user && !userDataReady)) {
    return (
      <div className="min-h-screen text-[#dce1fb] font-sans">
        <header className="bg-surface-container/95 fixed top-0 w-full z-50 border-b border-outline-variant/30">
          <div className="flex justify-between items-center px-4 py-3 w-full max-w-7xl mx-auto">
            <div className="flex items-center gap-3">
              <div className="skeleton-circle h-8 w-8"></div>
              <div className="space-y-2">
                <div className="skeleton-line h-4 w-32"></div>
                <div className="skeleton-line h-2.5 w-20"></div>
              </div>
            </div>
            <div className="skeleton-circle h-9 w-9"></div>
          </div>
        </header>

        <aside className="hidden md:flex flex-col fixed left-0 top-0 h-screen w-64 bg-surface-container border-r border-outline-variant/30 pt-24 pb-6 px-4 z-40">
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="skeleton-line h-10 w-full"></div>
            ))}
          </div>
          <div className="mt-auto space-y-3">
            <div className="skeleton-block h-14 w-full"></div>
            <div className="skeleton-line h-9 w-full"></div>
          </div>
        </aside>

        <main className="md:pl-64 pt-24 pb-32 px-4 md:px-6 max-w-7xl mx-auto space-y-6 min-h-screen">
          <section className="student-surface rounded-xl p-5 flex items-center gap-3">
            <div className="skeleton-circle h-11 w-11 shrink-0"></div>
            <div className="flex-1 space-y-2">
              <div className="skeleton-line h-3 w-32"></div>
              <div className="skeleton-line h-5 w-56 max-w-full"></div>
              <div className="skeleton-line h-3 w-44 max-w-full"></div>
            </div>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-12 gap-card-gap">
            <div className="md:col-span-5 lg:col-span-4 student-surface rounded-xl p-6 space-y-5">
              <div className="skeleton-line h-3 w-28"></div>
              <div className="skeleton-circle h-40 w-40 mx-auto"></div>
              <div className="skeleton-line h-3 w-full"></div>
            </div>
            <div className="md:col-span-7 lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-card-gap">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="student-surface rounded-xl p-5 space-y-4">
                  <div className="skeleton-line h-3 w-24"></div>
                  <div className="skeleton-line h-8 w-20"></div>
                  <div className="skeleton-line h-3 w-36"></div>
                </div>
              ))}
            </div>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-3 gap-card-gap">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="student-surface rounded-xl p-5 space-y-4">
                <div className="skeleton-line h-4 w-36"></div>
                <div className="skeleton-line h-3 w-full"></div>
                <div className="skeleton-line h-2 w-full"></div>
              </div>
            ))}
          </section>
        </main>

        <div className="fixed inset-x-0 bottom-0 md:hidden bg-surface-container-high/90 border-t border-outline-variant/20 px-4 pb-6 pt-3 z-50">
          <div className="flex justify-around">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="skeleton-circle h-8 w-8"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen text-[#dce1fb] font-sans">
        <AuthModal
          isOpen={true}
          onClose={() => {}}
          requireAuth={true}
          gateMessage={authGateMessage}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen text-[#dce1fb] font-sans">
      
      {/* Top Header navbar */}
      <header className="bg-surface-container/95 backdrop-blur-xl text-primary fixed top-0 w-full z-50 border-b border-outline-variant/30 shadow-sm">
        <div className="flex justify-between items-center px-4 py-3 w-full max-w-7xl mx-auto flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[28px]">school</span>
            <h1 className="text-[20px] font-bold text-primary tracking-tight font-sans">My Attendance</h1>
            <span className="text-[11px] text-on-surface-variant bg-surface-slate/30 px-2 py-0.5 rounded ml-2 font-mono hidden sm:inline">Student Portal</span>
            
            {user ? (
              <span className="flex items-center gap-1 text-[10px] text-status-safe bg-status-safe/10 border border-status-safe/30 px-2.5 py-0.5 rounded-full ml-2">
                <span className="w-1.5 h-1.5 rounded-full bg-status-safe animate-pulse"></span>
                Cloud Synced
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[10px] text-on-surface-variant bg-surface-slate/20 border border-outline-variant/30 px-2.5 py-0.5 rounded-full ml-2">
                <span className="w-1.5 h-1.5 rounded-full bg-on-surface-variant"></span>
                Local Mode
              </span>
            )}
          </div>
          
          <div className="flex items-center gap-4">
            
            {/* Sync trigger button if logged out */}
            {!user && (
              <button 
                onClick={() => setAuthModalOpen(true)}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-ai-glow to-primary text-white text-[11px] font-bold rounded-lg hover:brightness-110 active:scale-95 duration-200 transition-all shadow-md shadow-purple-500/10"
              >
                <span className="material-symbols-outlined text-[14px]">cloud_upload</span>
                Sign In
              </button>
            )}

            {/* Notifications panel dropdown bell */}
            <div className="relative" ref={notifDropdownRef}>
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  setIsNotifOpen(!isNotifOpen);
                }} 
                className="flex items-center gap-2 hover:bg-surface-bright/15 p-2 rounded-lg active:scale-95 duration-200 text-primary relative"
              >
                <span className="material-symbols-outlined">notifications</span>
                {notifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-status-critical"></span>
                )}
              </button>
              
              {isNotifOpen && (
                <div className="absolute right-0 mt-2 w-72 glass-card rounded-xl p-4 shadow-xl z-50 space-y-3">
                  <h4 className="text-[13px] font-bold border-b border-outline-variant/30 pb-2">Attendance Alerts</h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="text-[11px] text-on-surface-variant text-center py-4">No active warning alerts.</p>
                    ) : (
                      notifications.map(n => {
                        const icon = n.type === "drop" ? "report" : "warning";
                        const color = n.type === "drop" ? "text-status-drop" : "text-status-warning";
                        return (
                          <div key={n.id} className="flex items-start gap-2.5 p-2 rounded hover:bg-surface-slate/20 transition-all text-[11px] border border-outline-variant/10">
                            <span className={`material-symbols-outlined ${color} text-[18px]`}>{icon}</span>
                            <p className="text-on-surface-variant flex-1">{n.text}</p>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <button 
                    onClick={() => {
                      setDismissedNotificationIds(prev => [
                        ...new Set([...prev, ...notifications.map(n => n.id)])
                      ]);
                      setIsNotifOpen(false);
                    }} 
                    className="text-[11px] text-primary hover:underline w-full text-right mt-2 block"
                  >
                    Clear All
                  </button>
                </div>
              )}
            </div>

            {/* Profile trigger */}
            <button 
              onClick={() => navigateTo('#profile')} 
              className="h-9 w-9 rounded-full bg-secondary-container flex items-center justify-center border border-outline-variant/30 text-primary hover:brightness-115 active:scale-95 transition-all overflow-hidden"
            >
              {user ? (
                <div className="w-full h-full bg-primary/20 flex items-center justify-center text-primary font-bold text-[13px]">
                  {user.email.substring(0, 2).toUpperCase()}
                </div>
              ) : (
                <span className="font-bold text-[13px]">MA</span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Sidebar navigation menus for Desktop */}
      <aside className="hidden md:flex flex-col fixed left-0 top-0 h-screen w-64 bg-surface-container border-r border-outline-variant/30 pt-20 pb-6 px-4 z-40">
        <div className="flex-grow space-y-2 mt-4">
          {navItems.map(item => {
            const isActive = activeTab === item.hash;
            return (
              <a 
                key={item.hash}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(item.hash);
                }}
                className={`flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-all duration-200 ${isActive ? 'text-primary bg-surface-bright/15 font-bold drop-shadow-[0_0_8px_rgba(173,198,255,0.4)]' : 'text-on-surface-variant opacity-70 hover:bg-surface-bright/10 hover:text-primary hover:opacity-100'}`}
                href={item.hash}
              >
                <span 
                  className="material-symbols-outlined" 
                  style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
                >
                  {item.icon}
                </span>
                <span className="text-[12px] font-medium">{item.label}</span>
              </a>
            );
          })}
        </div>
        
        {/* Sidebar bottom operations */}
        <div className="border-t border-outline-variant/30 pt-4 space-y-2">
          {user ? (
            <div className="flex items-center justify-between p-2 rounded-lg bg-surface-slate/20 border border-outline-variant/20 mb-2">
              <div className="min-w-0">
                <p className="text-[10px] text-on-surface-variant font-bold truncate">{user.email}</p>
                <p className="text-[9px] text-status-safe">Cloud Connected</p>
              </div>
              <button 
                onClick={() => signOut(auth)}
                className="material-symbols-outlined text-[16px] text-status-critical hover:bg-status-critical/10 p-1.5 rounded"
                title="Sign Out"
              >
                logout
              </button>
            </div>
          ) : (
            <button 
              onClick={() => setAuthModalOpen(true)}
              className="w-full flex items-center justify-center gap-2 py-2 mb-2 rounded bg-gradient-to-r from-ai-glow to-primary text-white text-[11px] font-bold hover:brightness-110 active:scale-95 duration-200 shadow-lg shadow-purple-500/20"
            >
              <span className="material-symbols-outlined text-[16px]">cloud_sync</span>
              Sync Cloud Backup
            </button>
          )}

          <button 
            onClick={handleExportPDF} 
            className="w-full flex items-center justify-between px-3 py-2 rounded bg-primary/10 border border-primary/20 text-primary text-[11px] font-bold hover:bg-primary/20 transition-all"
          >
            <span>Export Report (PDF)</span>
            <span className="material-symbols-outlined text-[16px]">download</span>
          </button>
          <div className="flex gap-2">
            <button 
              onClick={handleExportJSON} 
              className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded bg-surface-slate/30 border border-outline-variant/20 text-on-surface-variant text-[11px] hover:bg-surface-slate/50 transition-all font-semibold"
            >
              <span>Backup</span>
            </button>
            {isAdmin && (
              <button 
                onClick={triggerImportFile} 
                className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded bg-surface-slate/30 border border-outline-variant/20 text-on-surface-variant text-[11px] hover:bg-surface-slate/50 transition-all font-semibold"
              >
                <span>Restore</span>
              </button>
            )}
          </div>
          <input 
            type="file" 
            ref={fileInputRef} 
            className="hidden" 
            accept=".json" 
            onChange={handleImportFileChange}
          />
        </div>
      </aside>

      {/* Bottom navbar navigation menus for Mobile */}
      <nav className="md:hidden fixed bottom-0 w-full z-50 rounded-t-xl bg-surface-container-high/90 backdrop-blur-xl border-t border-outline-variant/20 shadow-[0_-4px_12px_rgba(0,0,0,0.3)]">
        <div className="flex justify-around items-center w-full px-2 pb-6 pt-3">
          {navItems.slice(0, 5).map(item => {
            const isActive = activeTab === item.hash;
            return (
              <a 
                key={item.hash}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(item.hash);
                }}
                className={`flex flex-col items-center justify-center cursor-pointer transition-transform duration-200 active:scale-90 ${isActive ? 'text-primary font-bold' : 'text-on-surface-variant opacity-70 hover:text-primary'}`}
                href={item.hash}
              >
                <span 
                  className="material-symbols-outlined" 
                  style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
                >
                  {item.icon}
                </span>
                <span className="text-[10px] font-medium">{item.label.split(" ")[0]}</span>
              </a>
            );
          })}
        </div>
      </nav>

      {/* Main workspace container panel rendering active router component */}
      <main className="md:pl-64 pt-24 pb-32 px-4 md:px-6 max-w-7xl mx-auto space-y-6 min-h-screen">
        {activeTab === '#dashboard' && <NextClassReminder subjects={subjects} />}
        
        {/* Render panels depending on activeTab hash */}
        {activeTab === '#dashboard' && (
          <Dashboard 
            subjects={subjects} 
            academicCalendar={academicCalendar}
            navigateTo={navigateTo} 
            exportToPDF={handleExportPDF}
            selectRecoverySubject={setSelectedRecoverySubjectId}
            toggleGroqChat={() => setIsChatOpen(!isChatOpen)}
            isAdmin={isAdmin}
          />
        )}

        {activeTab === '#attendance' && (
          <DailyAttendance 
            subjects={subjects} 
            onLogSession={handleLogSession}
            navigateTo={navigateTo}
          />
        )}

        {activeTab === '#calendar' && (
          <CalendarView 
            subjects={subjects} 
            academicCalendar={academicCalendar}
            onLogSession={handleLogSession}
            navigateTo={navigateTo}
          />
        )}

        {activeTab === '#recovery' && (
          <RecoveryLab 
            subjects={subjects} 
            toggleGroqChat={() => setIsChatOpen(!isChatOpen)}
            selectedRecoverySubjectId={selectedRecoverySubjectId}
          />
        )}

        {activeTab === '#setup' && (
          <SemesterSetup 
            subjects={subjects} 
            academicCalendar={academicCalendar}
            onSaveAcademicCalendar={handleSaveAcademicCalendar}
            onSaveSubject={handleSaveSubject}
            onDeleteSubject={handleDeleteSubject}
            onImportSubjects={handleImportScheduleSubjects}
            onPublishSharedSchedule={handlePublishSharedSchedule}
            onLoadSharedSchedule={handleLoadSharedSchedule}
            createSharedScheduleLink={createSharedScheduleLink}
            groqApiKey={activeGroqApiKey}
            user={user}
            isAdmin={isAdmin}
            userProfile={userProfile}
          />
        )}

        {activeTab === '#profile' && (
          <ProfileSettings 
            subjects={subjects} 
            onExportJSON={handleExportJSON}
            onImportJSON={handleImportJSON}
            onClearDatabase={handleClearDatabase}
            user={user}
            userProfile={userProfile}
            isAdmin={isAdmin}
            onCreateManagedStudent={handleCreateManagedStudent}
            groqApiKey={activeGroqApiKey}
            groqKeySource={activeGroqKeySource}
            groqConfigStatus={groqConfigStatus}
            onSaveSharedGroqKey={handleSaveSharedGroqKey}
            onSaveSessionGroqKey={handleSaveSessionGroqKey}
            onClearSessionGroqKey={handleClearSessionGroqKey}
            onSignInTrigger={() => setAuthModalOpen(true)}
          />
        )}

      </main>

      {/* Dynamic Floating AI Advisor consultative bubble trigger */}
      <div className="fixed bottom-24 right-6 md:bottom-8 z-40">
        <button 
          onClick={() => setIsChatOpen(!isChatOpen)} 
          className="h-14 w-14 rounded-full bg-gradient-to-tr from-ai-glow to-primary text-white shadow-lg shadow-purple-500/35 flex items-center justify-center hover:scale-110 active:scale-95 transition-transform group relative border border-white/20"
        >
          <span className="material-symbols-outlined text-2xl">auto_awesome</span>
          <div className="absolute -top-12 right-0 bg-surface-container-highest text-white text-[11px] px-3 py-1.5 rounded-lg border border-ai-glow/30 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity">
            Consult My Attendance AI
          </div>
        </button>
      </div>

      {/* Groq Chat dynamic sidebar panel drawer */}
      <GroqChat 
        subjects={subjects} 
        academicCalendar={academicCalendar}
        groqApiKey={activeGroqApiKey} 
        studentName={studentName}
        studentRollNo={studentRollNo}
        isOpen={isChatOpen} 
        onClose={() => setIsChatOpen(false)}
      />

      {/* Cloud Authentication modal dialog */}
      <AuthModal 
        isOpen={authModalOpen} 
        onClose={() => setAuthModalOpen(false)} 
        gateMessage={authGateMessage}
      />

    </div>
  );
}
