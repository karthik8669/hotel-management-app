import { db } from "./firebase-config.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  query,
  orderBy,
  where,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const profileSummary = document.getElementById("profile-summary");
const activeBooking = document.getElementById("active-booking");
const pastBookings = document.getElementById("past-bookings");
const restaurantOrders = document.getElementById("restaurant-orders");
const userQueriesContainer = document.getElementById("user-queries-container");
const queryAlert = document.getElementById("query-alert");
const queryForm = document.getElementById("query-form");

function getCurrentUser() {
  const storedUser = localStorage.getItem("currentUser");

  if (!storedUser) {
    return null;
  }

  try {
    return JSON.parse(storedUser);
  } catch {
    return null;
  }
}

function showQueryAlert(message) {
  if (queryAlert) {
    queryAlert.textContent = message;
  }
}

function formatQueryDate(value) {
  if (!value) {
    return "N/A";
  }

  if (typeof value?.toDate === "function") {
    return value.toDate().toLocaleString();
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "N/A" : date.toLocaleString();
}

function renderQueryCard(queryItem) {
  const reply = queryItem.reply?.trim?.() ? queryItem.reply : "";

  return `
    <article class="query-card">
      <div class="room-card__header">
        <h3>${queryItem.subject ?? "Query"}</h3>
        <span class="status-badge status-${String(queryItem.status || "open").toLowerCase()}">${queryItem.status ?? "Open"}</span>
      </div>
      <p class="query-card__meta">${formatQueryDate(queryItem.createdAt)}</p>
      <p class="query-card__message">${queryItem.message ?? ""}</p>
      ${reply ? `<div class="query-reply"><strong>Admin Reply:</strong><div>${reply}</div></div>` : ""}
    </article>
  `;
}

export async function fetchRoomById(roomId) {
  const roomRef = doc(db, "rooms", roomId);
  const snapshot = await getDoc(roomRef);
  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

export async function listMenuItems() {
  const menuRef = collection(db, "menu_items");
  const snapshot = await getDocs(menuRef);
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

export async function submitQuery() {
  const subjectSelect = document.getElementById("query-subject");
  const messageInput = document.getElementById("query-message");
  const subject = subjectSelect?.value?.trim();
  const message = messageInput?.value?.trim();
  const currentUser = getCurrentUser();

  if (!subject || !message) {
    throw new Error("Please select a subject and enter a message.");
  }

  const queryRef = doc(collection(db, "queries"));
  const queryId = queryRef.id;

  await setDoc(queryRef, {
    queryId,
    userId: currentUser?.uid ?? null,
    userName: currentUser?.name ?? "Guest",
    subject,
    message,
    reply: null,
    status: "Open",
    createdAt: new Date(),
  });

  if (queryForm) {
    queryForm.reset();
  }

  showQueryAlert(
    `Your query has been submitted successfully. Query ID: ${queryId}`,
  );
  return queryId;
}

queryForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    await submitQuery();
  } catch (error) {
    showQueryAlert(error?.message ?? "Unable to submit query.");
  }
});

export async function loadUserQueries() {
  if (!userQueriesContainer) {
    return [];
  }

  const currentUser = getCurrentUser();

  if (!currentUser?.uid) {
    userQueriesContainer.innerHTML = "<p>No queries yet</p>";
    return [];
  }

  const userQueries = query(
    collection(db, "queries"),
    where("userId", "==", currentUser.uid),
    orderBy("createdAt", "desc"),
  );

  const snapshot = await getDocs(userQueries);
  const queriesList = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));

  if (!queriesList.length) {
    userQueriesContainer.innerHTML = "<p>No queries yet</p>";
    return [];
  }

  userQueriesContainer.innerHTML = queriesList
    .map((queryItem) => renderQueryCard(queryItem))
    .join("");
  return queriesList;
}

if (userQueriesContainer) {
  loadUserQueries().catch((error) => {
    userQueriesContainer.textContent =
      error?.message ?? "Unable to load queries.";
  });
}

export function bindDashboardListeners(userId) {
  if (!userId) return [];

  const unsubscribeProfile = onSnapshot(
    doc(db, "users", userId),
    (snapshot) => {
      if (profileSummary) {
        profileSummary.textContent = snapshot.exists()
          ? `${snapshot.data().name ?? "Guest"} · ${snapshot.data().email ?? "No email set"}`
          : "Profile not found.";
      }
    },
  );

  const bookingsRef = collection(db, "bookings");
  const bookingsQuery = query(bookingsRef, where("userId", "==", userId));
  const unsubscribeBookings = onSnapshot(bookingsQuery, (snapshot) => {
    const bookings = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
    const active = bookings.find(
      (booking) =>
        booking.status === "confirmed" || booking.status === "booked",
    );
    const past = bookings.filter((booking) => booking !== active);

    if (activeBooking) {
      activeBooking.textContent = active
        ? JSON.stringify(active, null, 2)
        : "No active booking found.";
    }

    if (pastBookings) {
      pastBookings.textContent = past.length
        ? JSON.stringify(past, null, 2)
        : "No past bookings found.";
    }
  });

  const ordersRef = collection(db, "restaurant_orders");
  const ordersQuery = query(ordersRef, where("userId", "==", userId));
  const unsubscribeOrders = onSnapshot(ordersQuery, (snapshot) => {
    if (restaurantOrders) {
      const orders = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      restaurantOrders.textContent = orders.length
        ? JSON.stringify(orders, null, 2)
        : "No restaurant orders found.";
    }
  });

  return [unsubscribeProfile, unsubscribeBookings, unsubscribeOrders];
}
