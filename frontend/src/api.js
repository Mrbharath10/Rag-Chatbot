export const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export const LANGUAGE_OPTIONS = [
  { code: "auto", label: "Auto-Detect", badge: "AUTO", hint: "Ask in English, Tanglish, Tamil, Hindi, etc." },
  { code: "tanglish", label: "Tanglish (தமிழ் + Eng)", badge: "TANGLISH", hint: "Indha document pathi Tanglish-la kelunga!" },
  { code: "en", label: "English", badge: "EN", hint: "Ask a question about your documents..." },
  { code: "ta", label: "தமிழ் (Tamil)", badge: "தமிழ்", hint: "உங்கள் ஆவணங்களைப் பற்றி தமிழில் கேளுங்கள்..." },
  { code: "hi", label: "हिन्दी (Hindi)", badge: "हिन्दी", hint: "अपने दस्तावेज़ों के बारे में हिन्दी में पूछें..." },
  { code: "te", label: "తెలుగు (Telugu)", badge: "తెలుగు", hint: "మీ డాక్యుమెంట్ల గురించి తెలుగులో అడగండి..." },
  { code: "ml", label: "മലയാളം (Malayalam)", badge: "മലയാളം", hint: "നിങ്ങളുടെ ഡോക്യുമെന്റുകളെക്കുറിച്ച് ചോദിക്കൂ..." },
  { code: "kn", label: "ಕನ್ನಡ (Kannada)", badge: "ಕನ್ನಡ", hint: "ನಿಮ್ಮ ದಾಖಲೆಗಳ ಬಗ್ಗೆ ಕನ್ನಡದಲ್ಲಿ ಕೇಳಿ..." },
  { code: "es", label: "Español", badge: "ES", hint: "Haz una pregunta sobre tus documentos..." },
  { code: "fr", label: "Français", badge: "FR", hint: "Posez une question sur vos documents..." },
  { code: "de", label: "Deutsch", badge: "DE", hint: "Stellen Sie eine Frage zu Ihren Dokumenten..." },
];

export async function apiRequest(path, options = {}) {
  let response;

  try {
    response = await fetch(`${API_URL}${path}`, options);
  } catch (error) {
    throw new Error(
      `Cannot connect to the backend at ${API_URL}. ` +
        "Check that FastAPI is running and CORS allows your frontend origin.",
      { cause: error }
    );
  }

  const text = await response.text();
  let data = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!response.ok) {
    const detail = data.detail || data.message || data.error;

    const message = Array.isArray(detail)
      ? detail.map((item) => item.msg || JSON.stringify(item)).join(", ")
      : typeof detail === "string"
        ? detail
        : `Request failed with status ${response.status}`;

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return data;
}

export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
