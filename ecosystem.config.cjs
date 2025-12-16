module.exports = {
    apps: [{
        name: 'chatbot-baileys',
        script: 'server/index.ts',
        interpreter: 'node',
        interpreter_args: '--import tsx',
        instances: 1,
        autorestart: true,
        watch: false,
        max_memory_restart: '500M',
        env: {
            NODE_ENV: 'production',
            PORT: 3000
        }
    }]
}
