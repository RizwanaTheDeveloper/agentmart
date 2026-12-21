// External service addresses used by the backend. Change an address here, not in each file.

// Google Gemini: the chat API (OpenAI-compatible) and the direct generate call used for voice transcription and replies.
export const GEMINI_CHAT_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
export const GEMINI_FLASH_LITE_GENERATE_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

// OpenRouter and Hugging Face chat endpoints.
export const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const HUGGINGFACE_CHAT_URL = 'https://router.huggingface.co/v1/chat/completions';

// Cloudinary image hosting (the account name is added to this base).
export const CLOUDINARY_API_BASE = 'https://api.cloudinary.com/v1_1';
