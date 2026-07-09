const fs = require('fs');
let code = fs.readFileSync('App.tsx', 'utf-8');

code = code.replace(
  /\/\/ --- TELEGRAM NOTIFICATION ---\s*const message = `<b>\$\{title\}<\/b>\\n\\n\$\{body\}`;\s*sendTelegramMessage\(message\);/g,
  `// --- TELEGRAM NOTIFICATION ---
        // Dipindahkan ke server.ts agar berjalan di background
        // const message = \`<b>\${title}</b>\\n\\n\${body}\`;
        // sendTelegramMessage(message);`
);

fs.writeFileSync('App.tsx', code);
console.log('Fixed App.tsx');
