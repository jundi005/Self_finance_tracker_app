const fs = require('fs');
let code = fs.readFileSync('pages/CreateUser.tsx', 'utf-8');

code = code.replace(
  /premium_ends_at TIMESTAMP WITH TIME ZONE,/,
  `premium_ends_at TIMESTAMP WITH TIME ZONE,\n    telegram_chat_id TEXT,\n    telegram_bot_token TEXT,`
);

fs.writeFileSync('pages/CreateUser.tsx', code);
console.log('Updated CreateUser.tsx SQL');
