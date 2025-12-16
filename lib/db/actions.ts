import { db } from './index.js';
import { apiKeys, configs } from './schema.js';
import { eq } from 'drizzle-orm';

// Cache untuk instruction global
let cachedInstruction: string | null = null;

// API Keys
export async function getApiKeys(): Promise<string[]> {
    const keys = await db.select().from(apiKeys);
    return keys.map(k => k.key);
}

export async function addApiKey(key: string): Promise<void> {
    await db.insert(apiKeys).values({ key });
}

export async function deleteApiKey(id: number): Promise<void> {
    await db.delete(apiKeys).where(eq(apiKeys.id, id));
}

export async function getAllApiKeys() {
    return await db.select().from(apiKeys);
}

// Configs
export async function getConfig(key: string): Promise<string | null> {
    const result = await db.select().from(configs).where(eq(configs.key, key));
    return result[0]?.value ?? null;
}

export async function setConfig(key: string, value: string): Promise<void> {
    await db.insert(configs)
        .values({ key, value })
        .onConflictDoUpdate({
            target: configs.key,
            set: { value }
        });

    // Update cache jika instruction berubah
    if (key === 'instruction') {
        cachedInstruction = value;
    }
}

export async function getAllConfigs() {
    return await db.select().from(configs);
}

// Helper functions
export function getInstructionGlobal(): string | null {
    return cachedInstruction;
}

export async function loadInstructionToCache(): Promise<void> {
    cachedInstruction = await getConfig('instruction');
}

export async function getIsGroupResponseEnabled(): Promise<boolean> {
    const value = await getConfig('group_response');
    return value === 'true';
}
