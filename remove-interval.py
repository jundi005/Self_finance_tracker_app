with open('server.ts', 'r') as f:
    content = f.read()

old_interval = "setInterval(checkNotifications, 60000);\n\n// End Polling"
new_interval = "// Polling removed: Use edge function or cron service to hit /api/cron/check-notifications instead.\n// setInterval(checkNotifications, 60000);"
content = content.replace(old_interval, new_interval)

old_check = "async function checkNotifications() {"
new_check = "app.get('/api/cron/check-notifications', async (req, res) => {\n    await checkNotifications();\n    res.json({ success: true, message: 'Notifications checked' });\n});\n\nasync function checkNotifications() {"
content = content.replace(old_check, new_check)

with open('server.ts', 'w') as f:
    f.write(content)

print("done")
