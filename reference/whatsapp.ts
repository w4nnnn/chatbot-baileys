import makeWASocket, {
    DisconnectReason,
    useMultiFileAuthState,
    AuthenticationState,
    ConnectionState,
    WASocket,
    BaileysEventMap,
    downloadMediaMessage
} from 'baileys'
import pino from 'pino'
// @ts-ignore
import qrcode from 'qrcode-terminal'
import { textToGemini, mediaToGemini } from './gemini'
import { writeFile, unlink } from 'fs/promises'
import path from 'path'
import { getIsGroupResponseEnabled } from '../lib/db/actions'

// Suppress specific logs
const originalLog = console.log
const originalError = console.error

console.log = (...args) => {
    if (args[0] && typeof args[0] === 'string' && args[0].includes('Closing session')) return
    originalLog.apply(console, args)
}

console.error = (...args) => {
    if (args[0] && typeof args[0] === 'string' && args[0].includes('Closing session')) return
    originalError.apply(console, args)
}

// Simple in-memory store for recent messages
const messageStore: Record<string, any[]> = {}

function addMessageToStore(jid: string, msg: any) {
    if (!messageStore[jid]) {
        messageStore[jid] = []
    }
    messageStore[jid].push(msg)
    // Keep only last 20 messages to save memory
    if (messageStore[jid].length > 20) {
        messageStore[jid].shift()
    }
}

function getMessageHistory(jid: string, limit: number = 5) {
    if (!messageStore[jid]) return []
    return messageStore[jid].slice(-limit)
}

async function connectToWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys')

    const sock = makeWASocket({
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' }) as any,
    })

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update

        if (qr) {
            qrcode.generate(qr, { small: true })
        }

        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect?.error as any)?.output?.statusCode !== DisconnectReason.loggedOut
            console.log('connection closed due to ', lastDisconnect?.error, ', reconnecting ', shouldReconnect)
            if (shouldReconnect) {
                connectToWhatsApp()
            }
        } else if (connection === 'open') {
            console.log('opened connection')
        }
    })

    sock.ev.on('creds.update', saveCreds)

    sock.ev.on('messages.upsert', async (m: { messages: any[], type: string }) => {
        const msg = m.messages[0]
        if (!msg.message) return
        if (msg.message.protocolMessage) return
        if (msg.key.fromMe) return
        if (m.type !== 'notify') return

        const remoteJid = msg.key.remoteJid!
        const isGroup = remoteJid.endsWith('@g.us')

        // Check if group response is enabled
        if (isGroup) {
            const isGroupEnabled = await getIsGroupResponseEnabled()
            if (!isGroupEnabled) return
        }

        addMessageToStore(remoteJid, msg)

        const sender = msg.pushName || msg.key.remoteJid
        const messageSubtype = Object.keys(msg.message)[0]

        // Handle Text Messages
        const text = msg.message?.conversation || msg.message?.extendedTextMessage?.text

        // Handle Media Messages
        const isImage = messageSubtype === 'imageMessage'
        const isAudio = messageSubtype === 'audioMessage'

        if (isImage || isAudio) {
            console.log(`\n========================================\n`)
            console.log(`From: ${sender}`)
            console.log(`Media Type: ${messageSubtype}`)
            const caption = msg.message[messageSubtype]?.caption
            console.log(`Caption: ${caption || 'No caption'}\n`)

            let filePath: string | undefined

            try {
                // Download media
                const buffer = await downloadMediaMessage(
                    msg,
                    'buffer',
                    {}
                )

                const ext = isImage ? 'jpg' : 'mp3' // simplified extension handling
                const fileName = `temp_${msg.key.id}.${ext}`
                filePath = path.join(process.cwd(), fileName)

                await writeFile(filePath, buffer as Buffer)

                const mimeType = isImage ? 'image/jpeg' : 'audio/mp3'
                const prompt = caption || (isImage ? "Describe this image" : "Describe this audio")

                console.log('Processing media with Gemini...')
                const response = await mediaToGemini(filePath, mimeType, prompt)

                if (response) {
                    console.log(`Bot Reply: \n${response}\n`)
                    console.log(`========================================\n`)
                    const sentMsg = await sock.sendMessage(remoteJid, { text: response })
                    if (sentMsg) {
                        addMessageToStore(remoteJid, sentMsg)
                    }
                }

            } catch (error) {
                console.error('Error handling media:', error)
            } finally {
                if (filePath) {
                    try {
                        await unlink(filePath)
                        // console.log('Cleaned up temp file:', filePath)
                    } catch (err) {
                        // ignore if file doesn't exist or already deleted
                    }
                }
            }
            return
        }

        if (text) {
            console.log(`\n========================================\n`)
            console.log(`From: ${sender}`)
            console.log(`Message: ${text}\n`)

            const allMessages = getMessageHistory(remoteJid, 6) // Get 6 to see if we have history
            const historyMessages = allMessages.filter(m => m.key.id !== msg.key.id) // Exclude current message

            const history = historyMessages.map((m: any) => {
                const msgText = m.message?.conversation || m.message?.extendedTextMessage?.text
                if (!msgText) return null
                return {
                    role: m.key.fromMe ? 'model' : 'user',
                    parts: [{ text: msgText }]
                }
            }).filter(Boolean)

            try {
                const response = await textToGemini(text, history)
                if (response) {
                    console.log(`Bot Reply: \n${response}\n`)
                    console.log(`========================================\n`)
                    const sentMsg = await sock.sendMessage(remoteJid, { text: response })
                    if (sentMsg) {
                        addMessageToStore(remoteJid, sentMsg)
                    }
                }
            } catch (error) {
                console.error('Error generating response:', error)
            }
        }
    })
}

connectToWhatsApp()
