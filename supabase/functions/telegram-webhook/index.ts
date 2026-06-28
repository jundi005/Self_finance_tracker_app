import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'

serve(async (req) => {
  try {
    const update = await req.json()
    console.log("Received Telegram Update:", JSON.stringify(update))

    if (update.message && update.message.text) {
      const chatId = update.message.chat.id.toString()
      const text = update.message.text.trim()

      // Inisialisasi Supabase Client menggunakan environment variables bawaan Edge Function
      const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
      const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
      const telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? ''
      const supabase = createClient(supabaseUrl, supabaseServiceKey)

      const sendReply = async (messageText: string) => {
        if (!telegramBotToken) return;
        try {
          await fetch(`https://api.telegram.org/bot${telegramBotToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: chatId,
              text: messageText,
              parse_mode: 'HTML'
            })
          });
        } catch (e) {
          console.error("Failed to send telegram reply:", e);
        }
      }

      // Cari user berdasarkan telegram_chat_id
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("id")
        .eq("telegram_chat_id", chatId.toString())
        .single()

      if (profileError || !profile) {
        console.error("User not found for chat id:", chatId)
        await sendReply("❌ Akun Anda belum terhubung. Silakan hubungkan Telegram dari menu Pengaturan di aplikasi.");
        return new Response("OK", { status: 200 }) // Return OK agar telegram berhenti retrying
      }

      const userId = profile.id
      const lowerText = text.toLowerCase()

      // Logika pemilu kata kunci
      if (lowerText.startsWith("ide:") || lowerText.startsWith("idea:")) {
        const content = text.substring(text.indexOf(":") + 1).trim()
        if (content) {
          await supabase.from("ideas").insert({
            user_id: userId,
            title: content,
            is_checked: false
          })
          await sendReply(`✅ <b>Ide tersimpan:</b> ${content}`);
        }
      } else if (lowerText.startsWith("todo:")) {
        const content = text.substring(text.indexOf(":") + 1).trim()
        if (content) {
          await supabase.from("todos").insert({
            user_id: userId,
            text: content,
            is_completed: false
          })
          await sendReply(`✅ <b>To-Do tersimpan:</b> ${content}`);
        }
      } else if (lowerText.startsWith("agenda:")) {
        const content = text.substring(text.indexOf(":") + 1).trim()
        if (content) {
          await supabase.from("agendas").insert({
            user_id: userId,
            name: content
          })
          await sendReply(`✅ <b>Agenda tersimpan:</b> ${content}`);
        }
      } else {
        // Cek apakah format "teks angka" (misal: "makan 20000" atau "makan siang 25000")
        const match = text.match(/^(.*?)\s+(\d+)$/);
        if (match) {
          const notes = match[1].trim();
          const amount = parseInt(match[2], 10);
          
          if (amount > 0) {
             // Ambil wallet pertama user
             const { data: wallets } = await supabase.from("wallet_accounts")
                 .select("id, balance, name")
                 .eq("user_id", userId)
                 .or('is_archived.eq.false,is_archived.is.null')
                 .order('created_at', { ascending: true })
                 .limit(1);

             if (wallets && wallets.length > 0) {
                 const wallet = wallets[0];
                 // Menyesuaikan waktu ke WIB (GMT+7) jika perlu, tapi kita gunakan tanggal hari ini
                 const date = new Date().toISOString().split('T')[0];

                 // Insert expense
                 const { error: insertError } = await supabase.from("finance_records").insert({
                     user_id: userId,
                     date: date,
                     type: 'expense',
                     category: 'Lainnya',
                     amount: amount,
                     notes: notes,
                     wallet_account_id: wallet.id
                 });

                 if (!insertError) {
                     // Update balance
                     await supabase.from("wallet_accounts")
                         .update({ balance: wallet.balance - amount })
                         .eq("id", wallet.id);

                     await sendReply(`✅ <b>Pengeluaran dicatat!</b>\n\n📝 ${notes}\n💸 Rp ${amount.toLocaleString('id-ID')}\n💳 Menggunakan dompet: ${wallet.name}`);
                 } else {
                     await sendReply(`❌ Gagal menyimpan pengeluaran.`);
                 }
             } else {
                 await sendReply(`❌ Anda belum membuat dompet/rekening di aplikasi. Silakan buat dompet terlebih dahulu.`);
             }
          } else {
            // Default masuk ke todo jika angka 0
            await supabase.from("todos").insert({ user_id: userId, text: text, is_completed: false })
            await sendReply(`✅ <b>To-Do tersimpan:</b> ${text}`);
          }
        } else {
          // Default masuk ke todo jika tanpa prefix dan bukan format finance
          await supabase.from("todos").insert({
            user_id: userId,
            text: text,
            is_completed: false
          })
          await sendReply(`✅ <b>To-Do tersimpan:</b> ${text}`);
        }
      }
    }

    return new Response("OK", { status: 200 })
  } catch (err) {
    console.error("Error processing telegram webhook:", err)
    return new Response("Internal Server Error", { status: 500 })
  }
})
