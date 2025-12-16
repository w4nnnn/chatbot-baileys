import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../../lib/db/index.js';
import { users } from '../../lib/db/schema.js';
import { eq } from 'drizzle-orm';

const router = Router();

// Login
router.post('/login', async (req: Request, res: Response) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ error: 'Username dan password diperlukan' });
        }

        const user = await db.select().from(users).where(eq(users.username, username)).get();

        if (!user) {
            return res.status(401).json({ error: 'Username atau password salah' });
        }

        const isValid = await bcrypt.compare(password, user.password);

        if (!isValid) {
            return res.status(401).json({ error: 'Username atau password salah' });
        }

        req.session.userId = user.id;
        req.session.username = user.username;

        res.json({
            success: true,
            user: { id: user.id, username: user.username }
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// Logout
router.post('/logout', (req: Request, res: Response) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ error: 'Gagal logout' });
        }
        res.clearCookie('connect.sid');
        res.json({ success: true });
    });
});

// Get current user
router.get('/me', (req: Request, res: Response) => {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }

    res.json({
        id: req.session.userId,
        username: req.session.username
    });
});

// Update profile
router.put('/profile', async (req: Request, res: Response) => {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }

    try {
        const { username, currentPassword, newPassword } = req.body;
        const userId = req.session.userId;

        // Get current user
        const user = await db.select().from(users).where(eq(users.id, userId)).get();
        if (!user) {
            return res.status(404).json({ error: 'User tidak ditemukan' });
        }

        // Verify current password
        const isValid = await bcrypt.compare(currentPassword, user.password);
        if (!isValid) {
            return res.status(401).json({ error: 'Password saat ini salah' });
        }

        // Prepare update data
        const updateData: { username?: string; password?: string } = {};

        if (username && username !== user.username) {
            // Check if username already exists
            const existingUser = await db.select().from(users).where(eq(users.username, username)).get();
            if (existingUser) {
                return res.status(400).json({ error: 'Username sudah digunakan' });
            }
            updateData.username = username;
        }

        if (newPassword) {
            updateData.password = await bcrypt.hash(newPassword, 10);
        }

        if (Object.keys(updateData).length === 0) {
            return res.status(400).json({ error: 'Tidak ada perubahan' });
        }

        // Update user
        await db.update(users).set(updateData).where(eq(users.id, userId));

        // Update session if username changed
        if (updateData.username) {
            req.session.username = updateData.username;
        }

        res.json({
            success: true,
            user: {
                id: userId,
                username: updateData.username || user.username
            }
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
