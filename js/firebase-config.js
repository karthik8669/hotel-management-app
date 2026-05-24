import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB9XlboSYCC8MkUPlxI99jdiFedNqyy9Ig",
  authDomain: "hotel-management-fc2c3.firebaseapp.com",
  projectId: "hotel-management-fc2c3",
  storageBucket: "hotel-management-fc2c3.firebasestorage.app",
  messagingSenderId: "1033486724021",
  appId: "1:1033486724021:web:00c9a8d77f6bd2cf6447fc",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };
export default app;
