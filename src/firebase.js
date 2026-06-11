// Firebase configuration for My Attendance Tracker
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

export const firebaseConfig = {
  apiKey: "AIzaSyDVdLA__HiCiCzI-MhXKWEGkudysF4oxos",
  authDomain: "myattendance-6b2f4.firebaseapp.com",
  projectId: "myattendance-6b2f4",
  storageBucket: "myattendance-6b2f4.firebasestorage.app",
  messagingSenderId: "514478448601",
  appId: "1:514478448601:web:4be3089766e477a2a343c8",
  measurementId: "G-KHX21NM65E"
};

// Initialize Firebase App
const app = initializeApp(firebaseConfig);

// Export Auth and Firestore services
export const auth = getAuth(app);
export const db = getFirestore(app);

export default app;
