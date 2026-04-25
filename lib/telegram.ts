
export interface TelegramConfig {
  botToken: string;
  chatId: string;
}

export const getTelegramConfig = (): TelegramConfig | null => {
  const botToken = localStorage.getItem('telegram_bot_token');
  const chatId = localStorage.getItem('telegram_chat_id');
  
  if (botToken && chatId) {
    return { botToken, chatId };
  }
  return null;
};

export const sendTelegramMessage = async (message: string): Promise<boolean> => {
  const config = getTelegramConfig();
  if (!config) return false;

  try {
    const url = `https://api.telegram.org/bot${config.botToken}/sendMessage`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: config.chatId,
        text: message,
        parse_mode: 'HTML',
      }),
    });

    return response.ok;
  } catch (error) {
    console.error('Error sending Telegram message:', error);
    return false;
  }
};
