import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'http';
import { Server } from 'socket.io';
import session from 'express-session';
import apiRoutes from './routes/api.js';
import authRoutes from './routes/auth.js';
import { loadInstructionToCache } from '../lib/db/actions.js';
import { requireAuth } from './middleware/auth.js';
import { whatsappService } from './services/whatsapp.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
    cors: { origin: "*" }
});

const PORT = process.env.PORT || 3000;

// Session middleware
const sessionMiddleware = session({
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: false, // Set to true in production with HTTPS
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
});

if (!process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET is not defined in .env file');
}

// Middleware
app.use(cors({ credentials: true, origin: true }));
app.use(express.json());
app.use(sessionMiddleware);

// Auth Routes (public)
app.use('/api/auth', authRoutes);

// Protected API Routes
app.use('/api', requireAuth, apiRoutes);

// Serve static files from Vite build
const distPath = path.join(__dirname, '..', 'dist');
app.use(express.static(distPath));

// SPA fallback - serve index.html for all non-API routes
// Express 5 requires regex or named param instead of wildcard *
app.get(/^(?!\/api).*/, (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
});

// Socket.IO connection
io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    // Send current status on connect
    socket.emit('whatsapp:status', whatsappService.getStatus());

    const qr = whatsappService.getQR();
    if (qr) {
        // Generate QR as data URL and send
        import('qrcode').then(QRCode => {
            QRCode.default.toDataURL(qr, { width: 300, margin: 2 })
                .then(qrDataUrl => socket.emit('whatsapp:qr', qrDataUrl))
                .catch(console.error);
        });
    }

    socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
    });
});

// WhatsApp service events -> Socket.IO
whatsappService.on('status', (status) => {
    io.emit('whatsapp:status', status);
});

whatsappService.on('qr', async (qr) => {
    try {
        const QRCode = await import('qrcode');
        const qrDataUrl = await QRCode.default.toDataURL(qr, { width: 300, margin: 2 });
        io.emit('whatsapp:qr', qrDataUrl);
    } catch (error) {
        console.error('Error generating QR:', error);
    }
});

// Initialize and start server
async function start() {
    try {
        // Load instruction to cache
        await loadInstructionToCache();
        console.log('Instruction cache loaded');

        httpServer.listen(PORT, () => {
            console.log(`\n🚀 Server running at http://localhost:${PORT}`);
            console.log(`📱 WhatsApp Bot Admin Panel ready`);
            console.log(`🔌 Socket.IO enabled for real-time updates`);
            console.log(`\nUse the admin panel to start/stop the WhatsApp bot.\n`);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
}

start();
