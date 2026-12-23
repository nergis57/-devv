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
  socket.on("loans:updated", () => {
    loadLoans();
    loadBooks();
  });
}

async function apiRequest(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: authHeaders(options.headers || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `İstek hatası (${res.status})`);
  }
  return data;
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authMessage.textContent = "";
  try {
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const data = await apiRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    token = data.token || data.accessToken || "";
    localStorage.setItem("token", token);
    setAuthState(true, data.user?.email || email);
  } catch (err) {
    authMessage.textContent = err.message;
  }
});

registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authMessage.textContent = "";
  try {
    const name = document.getElementById("registerName").value.trim();
    const email = document.getElementById("registerEmail").value.trim();
    const password = document.getElementById("registerPassword").value;
    const data = await apiRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
    if (data.token) {
      token = data.token;
      localStorage.setItem("token", token);
      setAuthState(true, data.user?.email || email);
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
    const li = document.createElement("li");
    li.className = "list-item";
    li.textContent = author.name;
    authorsList.appendChild(li);

    const opt = document.createElement("option");
    opt.value = author.id;
    opt.textContent = author.name;
    bookAuthorSelect.appendChild(opt);
  }
}

authorForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = authorNameInput.value.trim();
  if (!name) return;
  await apiRequest("/api/authors", {
    method: "POST",
    body: JSON.stringify({ name }),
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
    const stock = book.stock ?? book.available_stock ?? 0;
    info.textContent = `${book.title} — ${book.author_name || "Yazar #" + book.author_id} (Stok: ${stock})`;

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
  const title = bookTitleInput.value.trim();
  const authorId = Number(bookAuthorSelect.value);
  const stock = Number(bookStockInput.value);

  await apiRequest("/api/books", {
    method: "POST",
    body: JSON.stringify({ title, authorId, author_id: authorId, stock }),
  });
  bookTitleInput.value = "";
  bookStockInput.value = "1";
  await loadBooks();
});

async function borrowBook(bookId) {
  await apiRequest("/api/loans", {
    method: "POST",
    body: JSON.stringify({ bookId, book_id: bookId }),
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
    const status = loan.returned_at || loan.status === "returned" ? "İade Edildi" : "Ödünçte";
    info.textContent = `${loan.book_title || "Kitap #" + loan.book_id} — ${status}`;

    row.appendChild(info);

    if (status === "Ödünçte") {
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
