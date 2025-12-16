import { Router } from 'express';
import { whatsappService } from '../services/whatsapp.js';
import {
    getAllApiKeys,
    addApiKey,
    deleteApiKey,
    getConfig,
    setConfig,
    getAllConfigs
} from '../../lib/db/actions.js';
import QRCode from 'qrcode';

const router = Router();

// ============ WhatsApp Routes ============

// Get WhatsApp status
router.get('/whatsapp/status', (req, res) => {
    res.json({
        status: whatsappService.getStatus(),
        hasQR: whatsappService.getQR() !== null
    });
});

// Get QR Code as base64 image
router.get('/whatsapp/qr', async (req, res) => {
    const qr = whatsappService.getQR();
    if (!qr) {
        return res.status(404).json({ error: 'QR code tidak tersedia' });
    }

    try {
        const qrDataUrl = await QRCode.toDataURL(qr, {
            width: 300,
            margin: 2
        });
        res.json({ qr: qrDataUrl });
    } catch (error) {
        res.status(500).json({ error: 'Gagal generate QR code' });
    }
});

// Start WhatsApp
router.post('/whatsapp/start', async (req, res) => {
    try {
        await whatsappService.start();
        res.json({ success: true, message: 'WhatsApp service started' });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// Stop WhatsApp
router.post('/whatsapp/stop', async (req, res) => {
    try {
        await whatsappService.stop();
        res.json({ success: true, message: 'WhatsApp service stopped' });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// Logout WhatsApp
router.post('/whatsapp/logout', async (req, res) => {
    try {
        await whatsappService.logout();
        res.json({ success: true, message: 'WhatsApp logged out' });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// ============ API Keys Routes ============

// Get all API keys
router.get('/keys', async (req, res) => {
    try {
        const keys = await getAllApiKeys();
        // Mask the keys for security
        const maskedKeys = keys.map(k => ({
            id: k.id,
            key: k.key.substring(0, 10) + '...' + k.key.substring(k.key.length - 4),
            createdAt: k.createdAt
        }));
        res.json(maskedKeys);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// Add new API key
router.post('/keys', async (req, res) => {
    try {
        const { key } = req.body;
        if (!key) {
            return res.status(400).json({ error: 'API key is required' });
        }
        await addApiKey(key);
        res.json({ success: true, message: 'API key added' });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// Delete API key
router.delete('/keys/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        await deleteApiKey(id);
        res.json({ success: true, message: 'API key deleted' });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// ============ Config Routes ============

// Get all configs
router.get('/configs', async (req, res) => {
    try {
        const configs = await getAllConfigs();
        res.json(configs);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// Get specific config
router.get('/configs/:key', async (req, res) => {
    try {
        const value = await getConfig(req.params.key);
        res.json({ key: req.params.key, value });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// Set config
router.put('/configs/:key', async (req, res) => {
    try {
        const { value } = req.body;
        if (value === undefined) {
            return res.status(400).json({ error: 'Value is required' });
        }
        await setConfig(req.params.key, value);
        res.json({ success: true, message: 'Config updated' });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
