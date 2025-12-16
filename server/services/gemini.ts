import { GoogleGenAI } from "@google/genai";
import { getApiKeys, getInstructionGlobal } from '../../lib/db/actions.js';

const KEY_HEALTH = new Map<string, { failureCount: number, backoffUntil: number }>();
const MAX_TRIES_PER_REQUEST = 4;
const KEY_FAILURE_THRESHOLD = 3;
const KEY_BACKOFF_MS = 5 * 60 * 1000;
const PER_KEY_TIMEOUT_MS = 30000;

async function sendWithTimeout(promise: Promise<any>, ms: number) {
    return await Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error('per-key timeout')), ms))
    ]);
}

function formattingPrefix() {
    const instruction = getInstructionGlobal() || "You are a helpful assistant.";
    const formattingPrefix = `gunakan format ini untuk penulisan:
\`*text*\` untuk bold
\`_text_\` untuk italic
\`1. \` untuk numbering
\`- \` untuk list poin`;

    return `${instruction}\n\n${formattingPrefix}`;
}

async function getApiKeysAndInstruction() {
    let apiKeysList = await getApiKeys();
    // Shuffle keys
    const keys = [...apiKeysList];
    for (let i = keys.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [keys[i], keys[j]] = [keys[j], keys[i]];
    }

    const finalInstruction = formattingPrefix();

    return { keys, instruction: finalInstruction };
}

export async function textToGemini(text: string, history: any[] = []) {
    const { keys, instruction } = await getApiKeysAndInstruction();

    if (keys.length === 0) {
        throw new Error("Tidak ada API Key yang tersedia. Tambahkan API Key di panel admin.");
    }

    const now = Date.now();
    const healthyKeys = keys.filter(k => {
        const s = KEY_HEALTH.get(k);
        return !s || (s.backoffUntil || 0) <= now;
    });

    const candidateKeys = healthyKeys.length > 0 ? healthyKeys : keys;
    const tries = Math.min(MAX_TRIES_PER_REQUEST, candidateKeys.length);

    let lastError;

    for (let attempt = 0; attempt < tries; attempt++) {
        const key = candidateKeys[attempt];
        try {
            const ai = new GoogleGenAI({ apiKey: key });
            const chat = ai.chats.create({
                model: "gemini-2.5-flash",
                history: history,
                config: {
                    systemInstruction: instruction
                }
            });

            const response = await sendWithTimeout(
                chat.sendMessage({ message: text }),
                PER_KEY_TIMEOUT_MS
            );

            KEY_HEALTH.set(key, { failureCount: 0, backoffUntil: 0 });
            return response.text;

        } catch (error: any) {
            const prev = KEY_HEALTH.get(key) || { failureCount: 0, backoffUntil: 0 };
            const failureCount = (prev.failureCount || 0) + 1;
            let backoffUntil = 0;
            if (failureCount >= KEY_FAILURE_THRESHOLD) {
                backoffUntil = Date.now() + KEY_BACKOFF_MS;
            }
            KEY_HEALTH.set(key, { failureCount, backoffUntil });

            console.warn(`Gemini error attempt ${attempt}:`, error?.message || error);
            lastError = error;
        }
    }

    throw new Error("Gagal mendapatkan jawaban setelah mencoba beberapa API Key.");
}

export async function mediaToGemini(filePath: string, mimeType: string, prompt: string) {
    const { keys, instruction } = await getApiKeysAndInstruction();

    if (keys.length === 0) {
        throw new Error("Tidak ada API Key yang tersedia. Tambahkan API Key di panel admin.");
    }

    const now = Date.now();
    const healthyKeys = keys.filter(k => {
        const s = KEY_HEALTH.get(k);
        return !s || (s.backoffUntil || 0) <= now;
    });

    const candidateKeys = healthyKeys.length > 0 ? healthyKeys : keys;
    const tries = Math.min(MAX_TRIES_PER_REQUEST, candidateKeys.length);

    let lastError;

    for (let attempt = 0; attempt < tries; attempt++) {
        const key = candidateKeys[attempt];
        try {
            const ai = new GoogleGenAI({ apiKey: key });
            const uploadResult = await ai.files.upload({
                file: filePath,
                config: { mimeType }
            });

            const response = await ai.models.generateContent({
                model: "gemini-2.5-flash",
                contents: [
                    {
                        role: 'user',
                        parts: [
                            {
                                fileData: {
                                    mimeType: uploadResult.mimeType,
                                    fileUri: uploadResult.uri
                                }
                            },
                            { text: prompt || "Describe this media" }
                        ]
                    }
                ],
                config: {
                    systemInstruction: instruction
                }
            });

            KEY_HEALTH.set(key, { failureCount: 0, backoffUntil: 0 });
            return response.text;

        } catch (error: any) {
            const prev = KEY_HEALTH.get(key) || { failureCount: 0, backoffUntil: 0 };
            const failureCount = (prev.failureCount || 0) + 1;
            let backoffUntil = 0;
            if (failureCount >= KEY_FAILURE_THRESHOLD) {
                backoffUntil = Date.now() + KEY_BACKOFF_MS;
            }
            KEY_HEALTH.set(key, { failureCount, backoffUntil });

            console.warn(`Gemini media error attempt ${attempt}:`, error?.message || error);
            lastError = error;
        }
    }

    throw new Error("Gagal mendapatkan jawaban media setelah mencoba beberapa API Key.");
}
