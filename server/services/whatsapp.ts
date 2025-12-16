import makeWASocket, {
    DisconnectReason,
    useMultiFileAuthState,
    WASocket,
    downloadMediaMessage
} from 'baileys';
import pino from 'pino';
import { textToGemini, mediaToGemini } from './gemini.js';
import { writeFile, unlink, rm } from 'fs/promises';
import path from 'path';
import { getIsGroupResponseEnabled } from '../../lib/db/actions.js';
import { EventEmitter } from 'events';

// Suppress specific Baileys logs
const originalLog = console.log;
const originalError = console.error;

console.log = (...args) => {
    const msg = args[0];
    if (msg && typeof msg === 'string' && msg.includes('Closing session')) return;
    if (msg && typeof msg === 'object' && msg._chains) return; // SessionEntry object
    originalLog.apply(console, args);
};

console.error = (...args) => {
    const msg = args[0];
    if (msg && typeof msg === 'string' && msg.includes('Closing session')) return;
    originalError.apply(console, args);
};

export type WhatsAppStatus = 'stopped' | 'connecting' | 'connected' | 'qr';

// QR Timeout in milliseconds (5 minutes)
const QR_TIMEOUT_MS = 5 * 60 * 1000;

class WhatsAppService extends EventEmitter {
    private sock: WASocket | null = null;
    private status: WhatsAppStatus = 'stopped';
    private qrCode: string | null = null;
    private messageStore: Record<string, any[]> = {};
    private authPath = 'auth_info_baileys';
    private shouldAutoReconnect = true;
    private qrTimeoutTimer: NodeJS.Timeout | null = null;
    private qrGeneratedAt: number | null = null;

    constructor() {
        super();
    }

    getStatus(): WhatsAppStatus {
        return this.status;
    }

    getQR(): string | null {
        return this.qrCode;
    }

    private setStatus(status: WhatsAppStatus) {
        this.status = status;
        this.emit('status', status);
    }

    private setQR(qr: string | null) {
        this.qrCode = qr;
        if (qr) {
            this.emit('qr', qr);
        } else {
            // Clear QR timeout when QR is cleared
            this.clearQRTimeout();
        }
    }

    private clearQRTimeout() {
        if (this.qrTimeoutTimer) {
            clearTimeout(this.qrTimeoutTimer);
            this.qrTimeoutTimer = null;
        }
        this.qrGeneratedAt = null;
    }

    private startQRTimeout() {
        // Only start timeout on first QR generation
        if (this.qrGeneratedAt === null) {
            this.qrGeneratedAt = Date.now();
            this.qrTimeoutTimer = setTimeout(() => {
                if (this.status === 'qr') {
                    console.log('QR code timeout after 5 minutes, stopping...');
                    this.stop();
                }
            }, QR_TIMEOUT_MS);
        }
    }

    private addMessageToStore(jid: string, msg: any) {
        if (!this.messageStore[jid]) {
            this.messageStore[jid] = [];
        }
        this.messageStore[jid].push(msg);
        // Keep only last 20 messages to save memory
        if (this.messageStore[jid].length > 20) {
            this.messageStore[jid].shift();
        }
    }

    private getMessageHistory(jid: string, limit: number = 5) {
        if (!this.messageStore[jid]) return [];
        return this.messageStore[jid].slice(-limit);
    }

    async start(): Promise<void> {
        if (this.status !== 'stopped') {
            console.log('WhatsApp service is already running');
            return;
        }

        this.shouldAutoReconnect = true;
        this.setStatus('connecting');
        await this.connect();
    }

    private async connect(): Promise<void> {
        try {
            const { state, saveCreds } = await useMultiFileAuthState(this.authPath);

            this.sock = makeWASocket({
                auth: state,
                printQRInTerminal: false,
                logger: pino({ level: 'silent' }) as any,
            });

            this.sock.ev.on('connection.update', (update) => {
                const { connection, lastDisconnect, qr } = update;

                if (qr) {
                    this.setQR(qr);
                    this.setStatus('qr');
                    this.startQRTimeout();
                    console.log('QR Code generated, waiting for scan...');
                }

                if (connection === 'close') {
                    const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
                    const isLoggedOut = statusCode === DisconnectReason.loggedOut;
                    console.log('Connection closed:', lastDisconnect?.error?.message || 'Unknown reason');

                    // Only reconnect if:
                    // 1. Not manually stopped (shouldAutoReconnect = true)
                    // 2. Not logged out
                    // 3. Status is not already stopped
                    if (this.shouldAutoReconnect && !isLoggedOut && this.status !== 'stopped') {
                        console.log('Reconnecting...');
                        setTimeout(() => this.connect(), 3000);
                    } else {
                        this.setStatus('stopped');
                        this.setQR(null);
                    }
                } else if (connection === 'open') {
                    console.log('WhatsApp connected successfully!');
                    this.setStatus('connected');
                    this.setQR(null);
                    this.clearQRTimeout();
                }
            });

            this.sock.ev.on('creds.update', saveCreds);

            this.sock.ev.on('messages.upsert', async (m: { messages: any[], type: string }) => {
                await this.handleMessage(m);
            });

        } catch (error) {
            console.error('Error connecting to WhatsApp:', error);
            this.setStatus('stopped');
            this.setQR(null);
        }
    }

    private async handleMessage(m: { messages: any[], type: string }) {
        const msg = m.messages[0];
        if (!msg.message) return;
        if (msg.message.protocolMessage) return;
        if (msg.key.fromMe) return;
        if (m.type !== 'notify') return;

        const remoteJid = msg.key.remoteJid!;
        const isGroup = remoteJid.endsWith('@g.us');

        // Check if group response is enabled
        if (isGroup) {
            const isGroupEnabled = await getIsGroupResponseEnabled();
            if (!isGroupEnabled) return;
        }

        this.addMessageToStore(remoteJid, msg);

        const sender = msg.pushName || msg.key.remoteJid;
        const messageSubtype = Object.keys(msg.message)[0];

        // Handle Text Messages
        const text = msg.message?.conversation || msg.message?.extendedTextMessage?.text;

        // Handle Media Messages
        const isImage = messageSubtype === 'imageMessage';
        const isAudio = messageSubtype === 'audioMessage';

        if (isImage || isAudio) {
            console.log(`\n========================================\n`);
            console.log(`From: ${sender}`);
            console.log(`Media Type: ${messageSubtype}`);
            const caption = msg.message[messageSubtype]?.caption;
            console.log(`Caption: ${caption || 'No caption'}\n`);

            let filePath: string | undefined;

            try {
                // Download media
                const buffer = await downloadMediaMessage(
                    msg,
                    'buffer',
                    {}
                );

                const ext = isImage ? 'jpg' : 'mp3';
                const fileName = `temp_${msg.key.id}.${ext}`;
                filePath = path.join(process.cwd(), fileName);

                await writeFile(filePath, buffer as Buffer);

                const mimeType = isImage ? 'image/jpeg' : 'audio/mp3';
                const prompt = caption || (isImage ? "Describe this image" : "Describe this audio");

                console.log('Processing media with Gemini...');
                const response = await mediaToGemini(filePath, mimeType, prompt);

                if (response && this.sock) {
                    console.log(`Bot Reply: \n${response}\n`);
                    console.log(`========================================\n`);
                    const sentMsg = await this.sock.sendMessage(remoteJid, { text: response });
                    if (sentMsg) {
                        this.addMessageToStore(remoteJid, sentMsg);
                    }
                }

            } catch (error) {
                console.error('Error handling media:', error);
            } finally {
                if (filePath) {
                    try {
                        await unlink(filePath);
                    } catch (err) {
                        // ignore if file doesn't exist or already deleted
                    }
                }
            }
            return;
        }

        if (text) {
            console.log(`\n========================================\n`);
            console.log(`From: ${sender}`);
            console.log(`Message: ${text}\n`);

            const allMessages = this.getMessageHistory(remoteJid, 6);
            const historyMessages = allMessages.filter(m => m.key.id !== msg.key.id);

            const history = historyMessages.map((m: any) => {
                const msgText = m.message?.conversation || m.message?.extendedTextMessage?.text;
                if (!msgText) return null;
                return {
                    role: m.key.fromMe ? 'model' : 'user',
                    parts: [{ text: msgText }]
                };
            }).filter(Boolean);

            try {
                const response = await textToGemini(text, history);
                if (response && this.sock) {
                    console.log(`Bot Reply: \n${response}\n`);
                    console.log(`========================================\n`);
                    const sentMsg = await this.sock.sendMessage(remoteJid, { text: response });
                    if (sentMsg) {
                        this.addMessageToStore(remoteJid, sentMsg);
                    }
                }
            } catch (error) {
                console.error('Error generating response:', error);
            }
        }
    }

    async stop(): Promise<void> {
        if (this.status === 'stopped') {
            console.log('WhatsApp service is already stopped');
            return;
        }

        // Disable auto-reconnect
        this.shouldAutoReconnect = false;
        this.clearQRTimeout();

        if (this.sock) {
            this.sock.end(undefined);
            this.sock = null;
        }

        this.setStatus('stopped');
        this.setQR(null);
        this.messageStore = {};
        console.log('WhatsApp service stopped');
    }

    async logout(): Promise<void> {
        // Disable auto-reconnect first
        this.shouldAutoReconnect = false;
        this.clearQRTimeout();

        if (this.sock) {
            try {
                await this.sock.logout();
            } catch (error) {
                console.error('Error during logout:', error);
            }
            this.sock.end(undefined);
            this.sock = null;
        }

        // Delete auth folder
        try {
            await rm(this.authPath, { recursive: true, force: true });
            console.log('Auth folder deleted');
        } catch (error) {
            console.error('Error deleting auth folder:', error);
        }

        this.setStatus('stopped');
        this.setQR(null);
        this.messageStore = {};
        console.log('WhatsApp logged out successfully');
    }
}

// Export singleton instance
export const whatsappService = new WhatsAppService();
