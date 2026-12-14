import os
from pathlib import Path
from typing import Dict, List, Optional

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv(dotenv_path=Path(__file__).resolve().parent / ".env", override=True)

api_key = os.getenv("GEMINI_API_KEY")

client = genai.Client(
    api_key=api_key,
    http_options=types.HttpOptions(
        timeout=20000,
        retry_options=types.HttpRetryOptions(attempts=1),
    ),
)

# Ordered by speed & reliability; falls back immediately on transient 503/429
GEMINI_MODELS = [
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.6-flash",
]

LANGUAGE_INSTRUCTIONS: Dict[str, str] = {
    "auto": (
        "Detect the language and script of the user's question automatically and reply in that EXACT language/style. "
        "Important: If the user writes in Tanglish (Tamil words written in English/Roman letters mixed with English, "
        "e.g., 'indha document la enna iruku', 'summary sollu', 'epdi work agudhu'), you MUST reply in natural, friendly Tanglish "
        "(Romanized Tamil mixed with English terms, NOT Tamil Unicode script). "
        "If the user writes in Tamil script (தமிழ்), Hindi, Telugu, Malayalam, Kannada, Spanish, French, German, or English, reply in that same language and script."
    ),
    "en": "Reply strictly in clear, concise English.",
    "tanglish": (
        "Reply strictly in natural Tanglish (conversational Tamil written in English/Roman alphabet mixed naturally with English technical words, "
        "e.g., 'Indha document-la mukkiyama...', 'Idhoda meaning enna na...'). "
        "Do NOT use Tamil Unicode characters (தமிழ் script); write Tamil words in Romanized Latin letters only."
    ),
    "ta": "Reply strictly in natural, clear Tamil (தமிழ் Unicode script).",
    "hi": "Reply strictly in natural, clear Hindi (हिन्दी Devanagari script).",
    "te": "Reply strictly in natural, clear Telugu (తెలుగు script).",
    "ml": "Reply strictly in natural, clear Malayalam (മലയാളം script).",
    "kn": "Reply strictly in natural, clear Kannada (ಕನ್ನಡ script).",
    "es": "Reply strictly in natural, clear Spanish (Español).",
    "fr": "Reply strictly in natural, clear French (Français).",
    "de": "Reply strictly in natural, clear German (Deutsch).",
}

NO_INFO_MESSAGES: Dict[str, str] = {
    "en": "I don't have enough information in your uploaded documents to answer that.",
    "tanglish": "Neenga upload panna documents-la indha kelvikku podhumana thagaval illai.",
    "ta": "நீங்கள் பதிவேற்றிய ஆவணங்களில் இந்தக் கேள்விக்குப் போதுமான தகவல் இல்லை.",
    "hi": "आपके अपलोड किए गए दस्तावेज़ों में इस प्रश्न का उत्तर देने के लिए पर्याप्त जानकारी नहीं है।",
    "te": "మీరు అప్‌లోడ్ చేసిన డాక్యుమెంట్లలో ఈ ప్రశ్నకు సమాధానం ఇవ్వడానికి తగిన సమాచారం లేదు.",
    "ml": "നിങ്ങൾ അപ്‌ലോഡ് ചെയ്ത ഡോക്യുമെന്റുകളിൽ ഈ ചോദ്യത്തിന് മറുപടി നൽകാൻ ആവശ്യമായ വിവരങ്ങളില്ല.",
    "kn": "ನೀವು ಅಪ್‌ಲೋಡ್ ಮಾಡಿದ ದಾಖಲೆಗಳಲ್ಲಿ ಈ ಪ್ರಶ್ನೆಗೆ ಉತ್ತರಿಸಲು ಸಾಕಷ್ಟು ಮಾಹಿತಿ ಇಲ್ಲ.",
    "es": "No tengo suficiente información en tus documentos subidos para responder eso.",
    "fr": "Je n'ai pas assez d'informations dans vos documents téléchargés pour répondre à cette question.",
    "de": "Ich habe nicht genügend Informationen in Ihren hochgeladenen Dokumenten, um diese Frage zu beantworten.",
}


def _generate_with_fallback(prompt: str) -> str:
    last_error: Optional[Exception] = None
    for model_name in GEMINI_MODELS:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
            )
            if response and response.text:
                return response.text.strip()
        except Exception as exc:
            last_error = exc
            continue
    raise RuntimeError(f"All Gemini models failed: {last_error}")


def get_no_info_message(language: str = "auto") -> str:
    return NO_INFO_MESSAGES.get(language, NO_INFO_MESSAGES["en"])


def expand_multilingual_queries(question: str) -> List[str]:
    """Produce English search query alongside the original query for cross-lingual RAG."""
    q = question.strip()
    if not q:
        return []
    queries = [q]
    prompt = (
        "Convert the following user question (which may be in Tanglish, Tamil, Hindi, Telugu, Malayalam, Kannada, "
        "Spanish, French, German, or English) into a short, keyword-rich English search query for retrieving "
        "relevant document passages. Reply with ONLY the English search query on a single line, no quotes or extra text.\n\n"
        f"Question: {q}"
    )
    try:
        translated = _generate_with_fallback(prompt)
        if translated and translated.lower() != q.lower():
            queries.append(translated)
    except Exception:
        pass
    return queries


def generate_answer(
    question: str,
    context: str,
    language: str = "auto",
    history: Optional[List[Dict[str, str]]] = None,
) -> str:
    lang_code = (language or "auto").lower()
    lang_instruction = LANGUAGE_INSTRUCTIONS.get(lang_code, LANGUAGE_INSTRUCTIONS["auto"])

    history_block = ""
    if history:
        turns = []
        for msg in history[-6:]:
            role_label = "User" if msg.get("sender") == "user" else "Assistant"
            turns.append(f"{role_label}: {msg.get('content', '')}")
        history_block = "\nRecent Conversation:\n" + "\n".join(turns) + "\n"

    prompt = f"""You are a helpful, accurate multilingual RAG chatbot assistant.

Your job is to answer the user's question using ONLY the information provided in the Context below (and conversation continuity if relevant).
Do NOT invent facts outside the Context.
If the answer cannot be found in the Context, clearly state that there is not enough information in the provided documents (in the requested/detected response language).

Language & Style Rule:
{lang_instruction}

Context:
{context}
{history_block}
User Question:
{question}

Answer:"""

    return _generate_with_fallback(prompt)


if __name__ == "__main__":
    question = "What is RAG? Tanglish la sollu"
    context = (
        "RAG stands for Retrieval-Augmented Generation. "
        "RAG combines information retrieval with a language model to generate better answers."
    )
    print(generate_answer(question, context, language="tanglish"))