const API = '/api';

function getAuthHeader() {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...getAuthHeader(), ...options.headers },
  });
  const data = res.ok ? await res.json().catch(() => ({})) : null;
  if (!res.ok) {
    const err = new Error(data?.error || res.statusText || 'Request failed');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const auth = {
  signup: (email, password, name, profilePictureUrl) =>
    request('/auth/signup', { method: 'POST', body: JSON.stringify({ email, password, name, profile_picture_url: profilePictureUrl }) }),
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => request('/auth/me'),
  getSummary: () => request('/auth/me/summary'),
  updateProfile: (data) =>
    request('/auth/profile', { method: 'PATCH', body: JSON.stringify({ name: data.name, profile_picture_url: data.profilePictureUrl }) }),
};

export const books = {
  list: (q, limit = 20, offset = 0) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    params.set('limit', limit);
    params.set('offset', offset);
    return request(`/books?${params}`);
  },
  get: (id) => request(`/books/${id}`),
  create: (body) => request('/books', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) => request(`/books/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (id) => request(`/books/${id}`, { method: 'DELETE' }),
  import: (file) => {
    const form = new FormData();
    form.append('file', file);
    return fetch(`${API}/books/import`, {
      method: 'POST',
      headers: getAuthHeader(),
      body: form,
    }).then(async (res) => {
      const data = res.ok ? await res.json().catch(() => ({})) : null;
      if (!res.ok) {
        const err = new Error(data?.error || res.statusText || 'Import failed');
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data;
    });
  },
};

export const borrowals = {
  my: () => request('/borrowals/my'),
  checkout: (bookId) =>
    request('/borrowals/checkout', { method: 'POST', body: JSON.stringify({ book_id: Number(bookId) }) }),
  checkin: (borrowalId) =>
    request('/borrowals/checkin', { method: 'POST', body: JSON.stringify({ borrowal_id: Number(borrowalId) }) }),
};

export const ai = {
  recommendations: () => request('/ai/recommendations'),
  summarize: (bookId, maxLines) =>
    request('/ai/summarize', {
      method: 'POST',
      body: JSON.stringify({ book_id: Number(bookId), max_lines: maxLines }),
    }),
  generateProfileImage: () =>
    request('/ai/generate-profile-image', { method: 'POST' }),
  generateReadingSummary: () =>
    request('/ai/generate-reading-summary', { method: 'POST' }),
  generateTheme: () =>
    request('/ai/generate-theme', { method: 'POST' }),
};
