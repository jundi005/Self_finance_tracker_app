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
      const supabase = createClient(supabaseUrl, supabaseServiceKey)

      // Cari user berdasarkan telegram_chat_id
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("id")
        .eq("telegram_chat_id", chatId)
        .single()

      if (profileError || !profile) {
        console.error("User not found for chat id:", chatId)
        return new Response("OK", { status: 200 }) // Return OK agar telegram berhenti retrying
      }

      const userId = profile.id
      const lowerText = text.toLowerCase()

      // Logika pemilu kata kunci
      if (lowerText.startsWith("ide:") || lowerText.startsWith("idea:")) {
        const content = text.split(":").slice(1).join(":").trim()
        if (content) {
          await supabase.from("ideas").insert({
            user_id: userId,
            title: content,
            is_checked: false
          })
        }
      } else if (lowerText.startsWith("todo:")) {
        const content = text.split(":").slice(1).join(":").trim()
        if (content) {
          await supabase.from("todos").insert({
            user_id: userId,
            text: content,
            is_completed: false
          })
        }
      } else if (lowerText.startsWith("agenda:")) {
        const content = text.split(":").slice(1).join(":").trim()
        if (content) {
          await supabase.from("agendas").insert({
            user_id: userId,
            name: content
          })
        }
      } else {
        // Default masuk ke todo jika tanpa prefix
        await supabase.from("todos").insert({
          user_id: userId,
          text: text,
          is_completed: false
        })
      }
    }

    return new Response("OK", { status: 200 })
  } catch (err) {
    console.error("Error processing telegram webhook:", err)
    return new Response("Internal Server Error", { status: 500 })
  }
})
