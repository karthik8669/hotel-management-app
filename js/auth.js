import {
  initializeApp,
  getApps,
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import {
  getAuth,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB9XlboSYCC8MkUPlxI99jdiFedNqyy9Ig",
  authDomain: "hotel-management-fc2c3.firebaseapp.com",
  projectId: "hotel-management-fc2c3",
  storageBucket: "hotel-management-fc2c3.firebasestorage.app",
  messagingSenderId: "1033486724021",
  appId: "1:1033486724021:web:00c9a8d77f6bd2cf6447fc",
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };

window.handleLogout = async function () {
  await signOut(auth);
  localStorage.removeItem("currentUser");
  window.location.href = "login.html";
};
window.logoutUser = window.handleLogout;

window.checkAuth = function () {
  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      window.location.href = "login.html";
      return;
    }
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists()) {
      const data = snap.data();
      localStorage.setItem("currentUser", JSON.stringify(data));
      if (
        window.location.pathname.includes("admin.html") &&
        data.role !== "admin"
      ) {
        window.location.href = "dashboard.html";
      }
    }
  });
};
