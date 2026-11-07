const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";
const API_URL = `${API_BASE_URL}/presentations`;
const LOCAL_STORAGE_KEY = "slideos_local_decks";

function getLocalDecks() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalDecks(decks) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(decks));
  } catch (e) {
    console.error("Failed to save local decks to localStorage", e);
  }
}

// Helper for auth headers (optional token)
const getHeaders = () => {
  const token = localStorage.getItem("token");
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
};

// 1. SAVE NEW PRESENTATION
export const savePresentation = async (data) => {
  let backendResult = null;
  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    if (response.ok) {
      backendResult = await response.json();
    }
  } catch (err) {
    console.warn("Backend save failed, falling back to local storage:", err.message);
  }

  const savedDeck = backendResult?.data || {
    _id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: data.title || "Untitled Presentation",
    prompt: data.prompt || "",
    theme: data.theme || "cornflower",
    slidesCount: data.slidesCount || (Array.isArray(data.content?.slides) ? data.content.slides.length : 0),
    content: data.content,
    updatedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };

  // Cache in local storage for instant guest access & offline resilience
  const localDecks = getLocalDecks().filter((d) => d._id !== savedDeck._id);
  saveLocalDecks([savedDeck, ...localDecks]);

  return { success: true, data: savedDeck };
};

// 2. GET LIST OF PRESENTATIONS
export const getMyPresentations = async () => {
  const token = localStorage.getItem("token");
  const localDecks = getLocalDecks();

  if (!token) {
    // Guest mode: return locally saved decks
    return { success: true, data: localDecks };
  }

  try {
    const response = await fetch(API_URL, {
      method: "GET",
      headers: getHeaders(),
    });
    if (response.ok) {
      const result = await response.json();
      const serverDecks = result?.data || [];
      
      // Merge any local-only decks that haven't been synced to server yet
      const serverIds = new Set(serverDecks.map((d) => d._id));
      const unSyncedLocal = localDecks.filter((d) => !serverIds.has(d._id) && d._id.startsWith("local-"));
      
      return { success: true, data: [...unSyncedLocal, ...serverDecks] };
    }
  } catch (err) {
    console.warn("Failed to fetch decks from server, falling back to local:", err.message);
  }

  return { success: true, data: localDecks };
};

// 3. GET ONE BY ID
export const getPresentationById = async (id) => {
  // If it's a client-only local deck, read directly from localStorage
  if (String(id).startsWith("local-")) {
    const localDecks = getLocalDecks();
    const found = localDecks.find((d) => d._id === id);
    if (found) return { success: true, data: found };
    throw new Error("Presentation not found in local storage");
  }

  try {
    const response = await fetch(`${API_URL}/${id}`, {
      method: "GET",
      headers: getHeaders(),
    });
    if (response.ok) {
      const result = await response.json();
      return result;
    }
  } catch (err) {
    console.warn("Server lookup failed, checking local cache:", err.message);
  }

  // Fallback to local storage cache
  const localDecks = getLocalDecks();
  const found = localDecks.find((d) => d._id === id);
  if (found) return { success: true, data: found };

  throw new Error("Presentation not found");
};

// 4. UPDATE PRESENTATION
export const updatePresentation = async (id, data) => {
  // Update local storage copy
  const localDecks = getLocalDecks();
  const existingIdx = localDecks.findIndex((d) => d._id === id);
  if (existingIdx !== -1) {
    localDecks[existingIdx] = {
      ...localDecks[existingIdx],
      ...data,
      updatedAt: new Date().toISOString(),
    };
    saveLocalDecks(localDecks);
  }

  if (String(id).startsWith("local-")) {
    return { success: true, data: localDecks[existingIdx] };
  }

  try {
    const response = await fetch(`${API_URL}/${id}`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    if (response.ok) {
      return response.json();
    }
  } catch (err) {
    console.warn("Remote update failed, preserved locally:", err.message);
  }

  return { success: true, data: existingIdx !== -1 ? localDecks[existingIdx] : null };
};

// 5. DELETE PRESENTATION
export const deletePresentation = async (id) => {
  // Remove from local storage
  const localDecks = getLocalDecks().filter((d) => d._id !== id);
  saveLocalDecks(localDecks);

  if (String(id).startsWith("local-")) {
    return { success: true, message: "Deleted locally" };
  }

  try {
    const response = await fetch(`${API_URL}/${id}`, {
      method: "DELETE",
      headers: getHeaders(),
    });
    if (response.ok) {
      return response.json();
    }
  } catch (err) {
    console.warn("Remote delete failed, deleted locally:", err.message);
  }

  return { success: true };
};

// Toggle public sharing for a deck
export const setPresentationPublic = async (id, isPublic) => {
  return updatePresentation(id, { isPublic });
};

// Public read-only deck fetch — no auth token, used by the /share/:id viewer.
export const getPublicPresentation = async (id) => {
  const response = await fetch(`${API_BASE_URL}/presentations/share/${id}`, {
    method: "GET",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data?.message || "Failed to load shared presentation");
  }
  return response.json();
};

// Claim guest presentations when user logs in with Google
export const claimGuestDecks = async () => {
  const token = localStorage.getItem("token");
  if (!token) return;

  const localDecks = getLocalDecks();
  // Find IDs that are valid MongoDB ObjectIds (not starting with local-)
  const mongoIds = localDecks
    .map((d) => d._id)
    .filter((id) => id && !String(id).startsWith("local-"));

  if (mongoIds.length > 0) {
    try {
      await fetch(`${API_URL}/claim`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ ids: mongoIds }),
      });
    } catch (e) {
      console.warn("Failed to claim guest decks:", e);
    }
  }
};
