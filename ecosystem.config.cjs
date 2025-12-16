module.exports = {
    apps: [
        {
            name: 'chatbot-baileys',
            script: 'npm',
            args: 'run start',
            instances: 1,
            autorestart: true,
            watch: false,
            max_memory_restart: '500M',
            env: {
                NODE_ENV: 'production',
            },
            // Restart setiap jam 12 malam (00:00)
            cron_restart: '0 0 * * *',
            // Restart dengan grace period
            kill_timeout: 5000,
            // Log configuration
            error_file: 'logs/error.log',
            out_file: 'logs/out.log',
            merge_logs: true,
            log_date_format: 'YYYY-MM-DD HH:mm:ss',
        }
    ]
};
