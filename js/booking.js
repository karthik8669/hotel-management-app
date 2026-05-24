// js/booking.js
import { auth, db } from "./firebase-config.js";
import {
  collection,
  getDocs,
  query,
  where,
  limit,
  orderBy,
  addDoc,
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";

function formatDateValue(v) {
  if (!v) return "";
  try {
    if (typeof v?.toDate === "function") return v.toDate().toLocaleDateString();
    return new Date(v).toLocaleDateString();
  } catch {
    return String(v);
  }
}

function getCurrentUser() {
  if (auth.currentUser) return auth.currentUser;
  try {
    const stored = JSON.parse(localStorage.getItem("currentUser") || "null");
    if (stored?.uid) {
      return {
        uid: stored.uid,
        email: stored.email || "",
        displayName: stored.name || stored.displayName || stored.email || "Anonymous",
      };
    }
  } catch {
    // ignore malformed storage data
  }
  return null;
}

async function waitForAuthUser(timeoutMs = 5000) {
  if (auth.currentUser) return auth.currentUser;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (user) => {
      if (settled) return;
      settled = true;
      resolve(user || null);
    };

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        unsubscribe();
        finish(user);
      }
    });

    setTimeout(() => {
      try {
        unsubscribe();
      } catch {
        // ignore
      }
      finish(auth.currentUser || null);
    }, timeoutMs);
  });
}

window.loadRooms = async function loadRooms() {
  const container = document.getElementById("roomsContainer");
  const roomTypeSelect = document.getElementById("roomType");
  if (container) container.innerHTML = "Loading...";
  if (roomTypeSelect) roomTypeSelect.innerHTML = "";

  try {
    const roomsSnap = await getDocs(collection(db, "rooms"));
    if (!roomsSnap || roomsSnap.empty) {
      if (container) container.innerHTML = "<p>No rooms available.</p>";
      return;
    }

    const typesSeen = new Set();
    if (container) container.innerHTML = "";

    roomsSnap.forEach((doc) => {
      const r = doc.data();
      const card = document.createElement("div");
      card.className = "room-card";
      const statusClass =
        (r.status || "").toLowerCase() === "available" ? "green" : "red";
      const amenities = (r.amenities || [])
        .map((a) => `<li>${a}</li>`)
        .join("");
      card.innerHTML = `
        <h3>${r.type} <span class="badge ${statusClass}">${r.status || ""}</span></h3>
        <p>Price: ₹${r.pricePerNight || 0} / night</p>
        <p>Capacity: ${r.capacity || ""}</p>
        <ul>${amenities}</ul>
        <button ${r.status !== "available" ? "disabled" : ""} class="book-now">Book Now</button>
      `;

      const btn = card.querySelector(".book-now");
      if (btn) {
        btn.addEventListener("click", () => {
          const select = document.getElementById("roomType");
          if (select) {
            select.value = r.type;
            select.dispatchEvent(new Event("change"));
          }
          const checkIn = document.getElementById("checkIn");
          if (checkIn) checkIn.focus();
          location.hash = "#book";
        });
      }

      if (container) container.appendChild(card);

      if (!typesSeen.has(r.type) && roomTypeSelect) {
        typesSeen.add(r.type);
        const opt = document.createElement("option");
        opt.value = r.type;
        opt.textContent = `${r.type} — ₹${r.pricePerNight || 0}/night`;
        roomTypeSelect.appendChild(opt);
      }
    });
  } catch (err) {
    console.error("loadRooms error", err);
    if (container) container.innerHTML = "<p>Error loading rooms.</p>";
  }
};

window.submitBooking = async function submitBooking(formData = null) {
  try {
    const user = (await waitForAuthUser()) || getCurrentUser();
    if (!user) {
      alert("You must be logged in to book.");
      return;
    }

    const roomType = formData?.roomType || formData?.room || document.getElementById("roomType")?.value;
    const checkIn = formData?.checkIn || formData?.checkin || document.getElementById("checkIn")?.value;
    const checkOut = formData?.checkOut || formData?.checkout || document.getElementById("checkOut")?.value;
    const guests =
      parseInt(formData?.guests || document.getElementById("guests")?.value || "1", 10) || 1;
    const specialRequests =
      formData?.specialRequests || formData?.special || document.getElementById("specialRequests")?.value || "";
    const messageEl = document.getElementById("bookingMessage");

    if (!roomType || !checkIn || !checkOut) {
      alert("Please fill in room type, check-in and check-out.");
      return;
    }

    const inDate = new Date(checkIn + "T00:00:00");
    const outDate = new Date(checkOut + "T00:00:00");
    const msPerDay = 1000 * 60 * 60 * 24;
    let nights = Math.round((outDate - inDate) / msPerDay);
    if (nights <= 0) nights = 1;

    // Prefer explicit price from the caller (dashboard), otherwise look up the room.
    let pricePerNight = Number(formData?.price || formData?.pricePerNight || 0);
    if (!pricePerNight) {
      const roomsQuery = query(
        collection(db, "rooms"),
        where("type", "==", roomType),
        limit(1),
      );
      const roomsSnap = await getDocs(roomsQuery);
      if (roomsSnap.empty) throw new Error("No room found for selected type");
      const room = roomsSnap.docs[0].data();
      pricePerNight = room.pricePerNight || room.price || 0;
    }
    const totalAmount = pricePerNight * nights;

    const booking = {
      userId: user.uid,
      userName: user.displayName || user.email || "Anonymous",
      roomType,
      checkIn,
      checkOut,
      nights,
      totalAmount,
      guests,
      specialRequests,
      status: "Confirmed",
      createdAt: formData?.createdAt ? new Date(formData.createdAt) : new Date(),
    };

    const ref = await addDoc(collection(db, "bookings"), booking);
    if (messageEl)
      messageEl.innerHTML = `<div class="success">Booking created. ID: ${ref.id}</div>`;
    const form = document.getElementById("bookingForm");
    if (form) form.reset();
    if (typeof window.getUserBookings === "function") {
      await window.getUserBookings();
    }
  } catch (err) {
    console.error("submitBooking error", err);
    const messageEl = document.getElementById("bookingMessage");
    if (messageEl)
      messageEl.innerHTML = `<div class="error">Error creating booking: ${err.message}</div>`;
    else alert("Error creating booking: " + err.message);
  }
};

window.getUserBookings = async function getUserBookings() {
  try {
    const user = (await waitForAuthUser()) || getCurrentUser();
    const tbody = document.querySelector("#bookingsTable tbody");
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="6">Loading...</td></tr>';
    if (!user) {
      tbody.innerHTML = '<tr><td colspan="6">Not signed in.</td></tr>';
      return [];
    }

    let docs = [];
    try {
      const q = query(
        collection(db, "bookings"),
        where("userId", "==", user.uid),
        orderBy("createdAt", "desc"),
      );
      const snap = await getDocs(q);
      docs = snap.docs;
    } catch (queryErr) {
      console.warn("Primary bookings query failed, falling back to client-side sort", queryErr);
      const snap = await getDocs(collection(db, "bookings"));
      docs = snap.docs
        .filter((docSnap) => docSnap.data()?.userId === user.uid)
        .sort((a, b) => {
          const aTime = a.data()?.createdAt?.toMillis?.() || new Date(a.data()?.createdAt || 0).getTime() || 0;
          const bTime = b.data()?.createdAt?.toMillis?.() || new Date(b.data()?.createdAt || 0).getTime() || 0;
          return bTime - aTime;
        });
    }

    if (!docs.length) {
      tbody.innerHTML = '<tr><td colspan="6">No bookings found.</td></tr>';
      return [];
    }

    const rows = docs.map((docSnap) => {
      const b = docSnap.data();
      return {
        id: docSnap.id,
        room: b.roomType || b.room || "",
        checkin: formatDateValue(b.checkIn),
        checkout: formatDateValue(b.checkOut),
        amount: b.totalAmount || 0,
        status: b.status || "",
      };
    });

    tbody.innerHTML = "";
    rows.forEach((rowData) => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${rowData.id}</td>
        <td>${rowData.room}</td>
        <td>${rowData.checkin}</td>
        <td>${rowData.checkout}</td>
        <td>₹${rowData.amount}</td>
        <td>${rowData.status}</td>
      `;
      tbody.appendChild(row);
    });
    return rows;
  } catch (err) {
    console.error("getUserBookings error", err);
    const tbody = document.querySelector("#bookingsTable tbody");
    if (tbody)
      tbody.innerHTML = '<tr><td colspan="6">Error loading bookings.</td></tr>';
    return [];
  }
};

window.submitQuery = async function submitQuery() {
  try {
    const user = (await waitForAuthUser()) || getCurrentUser();
    if (!user) {
      alert("You must be logged in to submit a query.");
      return;
    }

    const subject = document.getElementById("querySubject")?.value;
    const message = document.getElementById("queryMessage")?.value;
    if (!subject || !message) {
      alert("Please fill subject and message.");
      return;
    }

    const qDoc = {
      userId: user.uid,
      userName: user.displayName || user.email || "Anonymous",
      subject,
      message,
      reply: null,
      status: "Open",
      createdAt: new Date(),
    };

    await addDoc(collection(db, "queries"), qDoc);
    const form = document.getElementById("queryForm");
    if (form) form.reset();
    if (typeof window.getUserQueries === "function") window.getUserQueries();
    alert("Query submitted.");
  } catch (err) {
    console.error("submitQuery error", err);
    alert("Error submitting query: " + err.message);
  }
};

window.getUserQueries = async function getUserQueries() {
  try {
    const user = (await waitForAuthUser()) || getCurrentUser();
    const container = document.getElementById("queriesContainer");
    if (!container) return;
    container.innerHTML = "Loading...";
    if (!user) {
      container.innerHTML = "<p>Not signed in.</p>";
      return [];
    }

    let docs = [];
    try {
      const q = query(
        collection(db, "queries"),
        where("userId", "==", user.uid),
        orderBy("createdAt", "desc"),
      );
      const snap = await getDocs(q);
      docs = snap.docs;
    } catch (queryErr) {
      console.warn("Primary queries query failed, falling back to client-side sort", queryErr);
      const snap = await getDocs(collection(db, "queries"));
      docs = snap.docs
        .filter((docSnap) => docSnap.data()?.userId === user.uid)
        .sort((a, b) => {
          const aTime = a.data()?.createdAt?.toMillis?.() || new Date(a.data()?.createdAt || 0).getTime() || 0;
          const bTime = b.data()?.createdAt?.toMillis?.() || new Date(b.data()?.createdAt || 0).getTime() || 0;
          return bTime - aTime;
        });
    }

    if (!docs.length) {
      container.innerHTML = "<p>No queries found.</p>";
      return [];
    }

    const rows = docs.map((docSnap) => {
      const item = docSnap.data();
      return {
        id: docSnap.id,
        subject: item.subject || "",
        message: item.message || "",
        status: item.status || "",
        reply: item.reply || "",
      };
    });

    container.innerHTML = "";
    rows.forEach((item) => {
      const card = document.createElement("div");
      card.className = "query-card";
      let replyHtml = "";
      if (item.reply) replyHtml = `<div class="reply-box">${item.reply}</div>`;
      card.innerHTML = `
        <h4>${item.subject}</h4>
        <p>${item.message}</p>
        ${replyHtml}
        <small>Status: ${item.status}</small>
      `;
      container.appendChild(card);
    });
    return rows;
  } catch (err) {
    console.error("getUserQueries error", err);
    const container = document.getElementById("queriesContainer");
    if (container) container.innerHTML = "<p>Error loading queries.</p>";
    return [];
  }
};
