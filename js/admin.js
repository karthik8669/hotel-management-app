import { db } from './firebase-config.js';
import {
  collection,
  getDocs,
  query,
  where,
  orderBy,
  updateDoc,
  doc,
} from 'https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js';

function ensureAdmin() {
  const role = localStorage.getItem('role');
  if (role !== 'admin') {
    window.location.href = 'login.html';
    return false;
  }
  return true;
}

window.initAdmin = function initAdmin() {
  if (!ensureAdmin()) return;
  loadStats();
  loadAllBookings();
  loadAllUsers();
  loadAllQueries();
};

window.loadStats = async function loadStats() {
  if (!ensureAdmin()) return;
  try {
    const [bookingsSnap, usersSnap, queriesSnap, roomsSnap] = await Promise.all([
      getDocs(collection(db, 'bookings')),
      getDocs(collection(db, 'users')),
      getDocs(query(collection(db, 'queries'), where('status', '==', 'Open'))),
      getDocs(collection(db, 'rooms')),
    ]);

    const bEl = document.getElementById('stat-bookings');
    const uEl = document.getElementById('stat-users');
    const qEl = document.getElementById('stat-queries');
    const rEl = document.getElementById('stat-rooms');

    if (bEl) bEl.textContent = String(bookingsSnap.size);
    if (uEl) uEl.textContent = String(usersSnap.size);
    if (qEl) qEl.textContent = String(queriesSnap.size);
    if (rEl) rEl.textContent = String(roomsSnap.size);
  } catch (err) {
    console.error('loadStats error', err);
  }
};

window.loadAllBookings = async function loadAllBookings() {
  if (!ensureAdmin()) return;
  const tbody = document.querySelector('#allBookingsTable tbody');
  if (tbody) tbody.innerHTML = '<tr><td colspan="8">Loading...</td></tr>';
  try {
    const snap = await getDocs(query(collection(db, 'bookings'), orderBy('createdAt', 'desc')));
    if (!snap || snap.empty) {
      if (tbody) tbody.innerHTML = '<tr><td colspan="8">No bookings found.</td></tr>';
      return;
    }
    if (tbody) tbody.innerHTML = '';
    snap.forEach((d) => {
      const b = d.data();
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${d.id}</td>
        <td>${b.userName || ''}</td>
        <td>${b.roomType || ''}</td>
        <td>${b.checkIn || ''}</td>
        <td>${b.checkOut || ''}</td>
        <td>₹${b.totalAmount || 0}</td>
        <td>${b.status || ''}</td>
        <td><button class="btn-cancel" data-id="${d.id}">Cancel</button></td>
      `;
      if (tbody) tbody.appendChild(tr);
    });

    document.querySelectorAll('.btn-cancel').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.getAttribute('data-id');
        if (id) window.cancelBooking(id);
      });
    });
  } catch (err) {
    console.error('loadAllBookings error', err);
    if (tbody) tbody.innerHTML = '<tr><td colspan="8">Error loading bookings.</td></tr>';
  }
};

window.cancelBooking = async function cancelBooking(id) {
  if (!ensureAdmin()) return;
  if (!confirm('Cancel booking ' + id + '?')) return;
  try {
    await updateDoc(doc(db, 'bookings', id), { status: 'Cancelled' });
    await loadAllBookings();
    await loadStats();
    alert('Booking cancelled.');
  } catch (err) {
    console.error('cancelBooking error', err);
    alert('Error cancelling booking: ' + err.message);
  }
};

window.loadAllUsers = async function loadAllUsers() {
  if (!ensureAdmin()) return;
  const tbody = document.querySelector('#usersTable tbody');
  if (tbody) tbody.innerHTML = '<tr><td colspan="6">Loading...</td></tr>';
  try {
    const snap = await getDocs(query(collection(db, 'users'), orderBy('name')));
    if (!snap || snap.empty) {
      if (tbody) tbody.innerHTML = '<tr><td colspan="6">No users found.</td></tr>';
      return;
    }
    if (tbody) tbody.innerHTML = '';
    snap.forEach((d) => {
      const u = d.data();
      let joined = '';
      if (u.createdAt) {
        if (typeof u.createdAt.toDate === 'function') joined = u.createdAt.toDate().toLocaleDateString();
        else joined = new Date(u.createdAt).toLocaleDateString();
      }
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${d.id}</td>
        <td>${u.name || ''}</td>
        <td>${u.email || ''}</td>
        <td>${u.phone || ''}</td>
        <td>${u.role || ''}</td>
        <td>${joined}</td>
      `;
      if (tbody) tbody.appendChild(tr);
    });
  } catch (err) {
    console.error('loadAllUsers error', err);
    if (tbody) tbody.innerHTML = '<tr><td colspan="6">Error loading users.</td></tr>';
  }
};

window.loadAllQueries = async function loadAllQueries() {
  if (!ensureAdmin()) return;
  const container = document.getElementById('queriesContainer');
  if (container) container.innerHTML = 'Loading...';
  try {
    const snap = await getDocs(query(collection(db, 'queries'), orderBy('createdAt', 'desc')));
    if (!snap || snap.empty) {
      if (container) container.innerHTML = '<p>No queries found.</p>';
      return;
    }
    if (container) container.innerHTML = '';
    snap.forEach((d) => {
      const q = d.data();
      const card = document.createElement('div');
      card.className = 'query-card';
      const replySection = q.reply
        ? `<div class="reply-box">${q.reply}</div>`
        : `
          <textarea id="reply-${d.id}" placeholder="Write reply..."></textarea>
          <button data-id="${d.id}" class="btn-reply">Send Reply</button>
        `;
      card.innerHTML = `
        <h4>${q.subject || ''}</h4>
        <p>${q.message || ''}</p>
        <small>From: ${q.userName || q.userId || 'Guest'} — Status: ${q.status || ''}</small>
        ${replySection}
      `;
      if (container) container.appendChild(card);
    });

    document.querySelectorAll('.btn-reply').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const id = e.currentTarget.getAttribute('data-id');
        if (!id) return;
        await window.replyQuery(id);
      });
    });
  } catch (err) {
    console.error('loadAllQueries error', err);
    if (container) container.innerHTML = '<p>Error loading queries.</p>';
  }
};

window.replyQuery = async function replyQuery(id) {
  if (!ensureAdmin()) return;
  try {
    const textarea = document.getElementById('reply-' + id);
    if (!textarea) return;
    const replyText = textarea.value.trim();
    if (!replyText) {
      alert('Please write a reply.');
      return;
    }
    await updateDoc(doc(db, 'queries', id), { reply: replyText, status: 'Resolved' });
    await loadAllQueries();
    await loadStats();
    alert('Reply sent.');
  } catch (err) {
    console.error('replyQuery error', err);
    alert('Error sending reply: ' + err.message);
  }
};
  loadAllUsers().catch((error) => {
    usersTableBody.innerHTML = `<tr><td colspan="7">${error?.message ?? "Unable to load users."}</td></tr>`;
  });
}

export async function cancelBooking(bookingId) {
  const bookingRef = doc(db, "bookings", bookingId);
  await updateDoc(bookingRef, { status: "Cancelled" });
  await loadAllBookings();
}

window.cancelBooking = cancelBooking;

export async function loadAllBookings() {
  if (!bookingsTableBody) {
    return [];
  }

  const bookingsQuery = query(
    collection(db, "bookings"),
    orderBy("createdAt", "desc"),
  );
  const snapshot = await getDocs(bookingsQuery);
  const bookings = snapshot.docs.map((bookingDoc) => ({
    id: bookingDoc.id,
    ...bookingDoc.data(),
  }));

  if (!bookings.length) {
    bookingsTableBody.innerHTML =
      '<tr><td colspan="8">No bookings found.</td></tr>';
    return [];
  }

  bookingsTableBody.innerHTML = bookings
    .map((booking) => renderBookingRow(booking))
    .join("");
  return bookings;
}

if (bookingsTableBody) {
  loadAllBookings().catch((error) => {
    bookingsTableBody.innerHTML = `<tr><td colspan="8">${error?.message ?? "Unable to load bookings."}</td></tr>`;
  });
}

export async function replyToQuery(queryId) {
  const replyInput = document.getElementById(`reply-input-${queryId}`);
  const replyText = replyInput?.value?.trim();

  if (!replyText) {
    return;
  }

  const queryRef = doc(db, "queries", queryId);
  await updateDoc(queryRef, {
    reply: replyText,
    status: "Resolved",
    repliedAt: new Date(),
  });

  await loadAllQueries();
}

window.replyToQuery = replyToQuery;

export async function loadAllQueries() {
  if (!queriesContainer) {
    return [];
  }

  const queriesRef = query(
    collection(db, "queries"),
    orderBy("createdAt", "desc"),
  );
  const snapshot = await getDocs(queriesRef);
  const queriesList = snapshot.docs.map((queryDoc) => ({
    id: queryDoc.id,
    ...queryDoc.data(),
  }));

  if (!queriesList.length) {
    queriesContainer.innerHTML = "<p>No queries found.</p>";
    return [];
  }

  queriesContainer.innerHTML = queriesList
    .map((queryItem) => renderQueryCard(queryItem))
    .join("");
  return queriesList;
}

if (queriesContainer) {
  loadAllQueries().catch((error) => {
    queriesContainer.textContent = error?.message ?? "Unable to load queries.";
  });
}

const bookingsRef = collection(db, "bookings");
const usersRef = collection(db, "users");

onSnapshot(bookingsRef, (snapshot) => {
  if (bookingsTableBody) {
    const bookings = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data(),
    }));
    bookingsTableBody.innerHTML = bookings.length
      ? bookings.map((booking) => renderBookingRow(booking)).join("")
      : '<tr><td colspan="8">No bookings found.</td></tr>';
  }
});

onSnapshot(usersRef, (snapshot) => {
  if (usersTableBody) {
    const users = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data(),
    }));

    Promise.all(
      users.map(async (user) => {
        const bookingsCountSnapshot = await getCountFromServer(
          query(
            collection(db, "bookings"),
            where("userId", "==", user.uid ?? user.id),
          ),
        );

        return {
          user,
          bookingCount: bookingsCountSnapshot.data().count,
        };
      }),
    ).then((usersWithCounts) => {
      usersTableBody.innerHTML = usersWithCounts.length
        ? usersWithCounts
            .map(({ user, bookingCount }) => renderUserRow(user, bookingCount))
            .join("")
        : '<tr><td colspan="7">No users found.</td></tr>';
    });
  }
});

roomStatusForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(roomStatusForm);
  const roomId = formData.get("roomId");
  const status = formData.get("status");
  const roomRef = doc(db, "rooms", roomId);

  await updateDoc(roomRef, { status });
});
