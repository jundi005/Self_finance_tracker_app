const fs = require('fs');
let code = fs.readFileSync('pages/Settings.tsx', 'utf-8');

code = code.replace(
  /body: JSON\.stringify\(\{ userId: currentUser\.id, telegramChatId \}\)/,
  `body: JSON.stringify({ userId: currentUser.id, telegramChatId, telegramBotToken })`
);

fs.writeFileSync('pages/Settings.tsx', code);
console.log('Updated Settings.tsx');
