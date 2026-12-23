const API_BASE = "";
let token = localStorage.getItem("token") || "";
let socket = null;

const authSection = document.getElementById("authSection");
const appSection = document.getElementById("appSection");
const authStatus = document.getElementById("authStatus");
const authMessage = document.getElementById("authMessage");

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const logoutBtn = document.getElementById("logoutBtn");

const authorForm = document.getElementById("authorForm");
const authorNameInput = document.getElementById("authorName");
const authorsList = document.getElementById("authorsList");

const bookForm = document.getElementById("bookForm");
const bookTitleInput = document.getElementById("bookTitle");
const bookAuthorSelect = document.getElementById("bookAuthorId");
const bookStockInput = document.getElementById("bookStock");
const booksList = document.getElementById("booksList");

const loansList = document.getElementById("loansList");

function authHeaders(extra = {}) {
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

function setAuthState(isAuthenticated, userEmail = "") {
  if (isAuthenticated) {
    authSection.classList.add("hidden");
    appSection.classList.remove("hidden");
    authStatus.textContent = userEmail ? `Bağlı: ${userEmail}` : "Giriş yapıldı";
    authMessage.textContent = "";
    initSocket();
    loadAll();
  } else {
    token = "";
    localStorage.removeItem("token");
    authSection.classList.remove("hidden");
    appSection.classList.add("hidden");
    authStatus.textContent = "Giriş yapılmadı";
    if (socket) {
      socket.disconnect();
      socket = null;
    }
  }
}

function initSocket() {
  if (typeof io !== "function" || socket) return;
  socket = io();

  socket.on("books:updated", () => loadBooks());
  socket.on("book:created", () => loadBooks());
  socket.on("loans:updated", () => {
    loadLoans();
    loadBooks();
  });
  socket.on("notification", (payload) => {
    if (!payload?.type) return;
    if (payload.type === "author_created") loadAuthors();
    if (payload.type === "loan_created" || payload.type === "loan_returned") {
      loadLoans();
      loadBooks();
    }
  });
}

async function apiRequest(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: authHeaders(options.headers || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.message || `İstek hatası (${res.status})`);
  }
  return data;
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authMessage.textContent = "";
  try {
    const email = document.getElementById("loginEmail").value.trim();
    const sifre = document.getElementById("loginPassword").value;
    const data = await apiRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, eposta: email, sifre }),
    });
    token = data.token || data.accessToken || "";
    localStorage.setItem("token", token);
    setAuthState(true, data.user?.email || data.user?.eposta || email);
  } catch (err) {
    authMessage.textContent = err.message;
  }
});

registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authMessage.textContent = "";
  try {
    const ad_soyad = document.getElementById("registerName").value.trim();
    const email = document.getElementById("registerEmail").value.trim();
    const sifre = document.getElementById("registerPassword").value;
    const data = await apiRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ ad_soyad, email, eposta: email, sifre }),
    });
    if (data.token) {
      token = data.token;
      localStorage.setItem("token", token);
      setAuthState(true, data.user?.email || data.user?.eposta || email);
    } else {
      authMessage.textContent = "Kayıt tamamlandı, şimdi giriş yapabilirsiniz.";
    }
  } catch (err) {
    authMessage.textContent = err.message;
  }
});

logoutBtn.addEventListener("click", () => setAuthState(false));

async function loadAuthors() {
  const data = await apiRequest("/api/authors");
  const authors = Array.isArray(data) ? data : data.authors || [];

  authorsList.innerHTML = "";
  bookAuthorSelect.innerHTML = `<option value="">Yazar seçin</option>`;

  for (const author of authors) {
    const authorName = author.ad_soyad || author.name || `Yazar #${author.id}`;
    const li = document.createElement("li");
    li.className = "list-item";
    li.textContent = authorName;
    authorsList.appendChild(li);

    const opt = document.createElement("option");
    opt.value = author.id;
    opt.textContent = authorName;
    bookAuthorSelect.appendChild(opt);
  }
}

authorForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const ad_soyad = authorNameInput.value.trim();
  if (!ad_soyad) return;
  await apiRequest("/api/authors", {
    method: "POST",
    body: JSON.stringify({ ad_soyad }),
  });
  authorNameInput.value = "";
  await loadAuthors();
});

async function loadBooks() {
  const data = await apiRequest("/api/books");
  const books = Array.isArray(data) ? data : data.books || [];

  booksList.innerHTML = "";
  for (const book of books) {
    const row = document.createElement("div");
    row.className = "list-item";

    const info = document.createElement("span");
    const stock = book.musait_adet ?? book.stock ?? book.available_stock ?? 0;
    const title = book.baslik || book.title || `Kitap #${book.id}`;
    const authorLabel = book.yazar || book.author_name || `Yazar #${book.yazar_id ?? book.author_id}`;
    info.textContent = `${title} — ${authorLabel} (Müsait: ${stock})`;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Ödünç Al";
    btn.disabled = stock <= 0;
    btn.addEventListener("click", () => borrowBook(book.id));

    row.appendChild(info);
    row.appendChild(btn);
    booksList.appendChild(row);
  }
}

bookForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const baslik = bookTitleInput.value.trim();
  const yazar_id = Number(bookAuthorSelect.value);
  const adet = Number(bookStockInput.value);

  await apiRequest("/api/books", {
    method: "POST",
    body: JSON.stringify({
      baslik,
      yazar_id,
      toplam_adet: adet,
      musait_adet: adet,
    }),
  });
  bookTitleInput.value = "";
  bookStockInput.value = "1";
  await loadBooks();
});

async function borrowBook(bookId) {
  await apiRequest("/api/loans", {
    method: "POST",
    body: JSON.stringify({ kitap_id: bookId }),
  });
  await Promise.all([loadBooks(), loadLoans()]);
}

async function loadLoans() {
  const data = await apiRequest("/api/loans");
  const loans = Array.isArray(data) ? data : data.loans || [];

  loansList.innerHTML = "";
  for (const loan of loans) {
    const row = document.createElement("div");
    row.className = "list-item";

    const info = document.createElement("span");
    const isReturned =
      Boolean(loan.iade_tarihi || loan.returned_at) ||
      loan.durum === "iade_edildi" ||
      loan.status === "returned";
    const statusText = isReturned ? "İade Edildi" : "Ödünçte";
    const bookTitle = loan.kitap_basligi || loan.book_title || `Kitap #${loan.kitap_id ?? loan.book_id}`;
    info.textContent = `${bookTitle} — ${statusText}`;

    row.appendChild(info);

    if (!isReturned) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "İade Et";
      btn.addEventListener("click", () => returnLoan(loan.id));
      row.appendChild(btn);
    }

    loansList.appendChild(row);
  }
}

async function returnLoan(loanId) {
  await apiRequest(`/api/loans/${loanId}/return`, { method: "PATCH" });
  await Promise.all([loadBooks(), loadLoans()]);
}

async function loadAll() {
  try {
    await Promise.all([loadAuthors(), loadBooks(), loadLoans()]);
  } catch (err) {
    if (err.message.includes("401")) {
      setAuthState(false);
    } else {
      console.error(err);
    }
  }
}

if (token) {
  setAuthState(true);
} else {
  setAuthState(false);
}


   
