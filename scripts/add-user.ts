#!/usr/bin/env node
/**
 * Script untuk menambah user
 * Usage: npx tsx scripts/add-user.ts --username <username> --password <password>
 */

import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db } from '../lib/db/index.js';
import { users } from '../lib/db/schema.js';

async function main() {
    const args = process.argv.slice(2);

    let username = '';
    let password = '';

    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--username' || args[i] === '-u') {
            username = args[i + 1];
        }
        if (args[i] === '--password' || args[i] === '-p') {
            password = args[i + 1];
        }
    }

    if (!username || !password) {
        console.error('Usage: npx tsx scripts/add-user.ts -u <username> -p <password>');
        console.error('  atau: npm run add-user -- -u <username> -p <password>');
        process.exit(1);
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);

        await db.insert(users).values({
            username,
            password: hashedPassword
        });

        console.log(`✅ User "${username}" berhasil ditambahkan!`);
    } catch (error: any) {
        if (error.message.includes('UNIQUE constraint')) {
            console.error(`❌ Error: Username "${username}" sudah ada`);
        } else {
            console.error('❌ Error:', error.message);
        }
        process.exit(1);
    }
}

main();
