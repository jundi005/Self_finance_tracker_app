import os

files_to_fix = [
    'supabase/functions/telegram-webhook/index.ts',
    'supabase/functions/cron-schedule-reminder/index.ts'
]

for file in files_to_fix:
    with open(file, 'r') as f:
        content = f.read()
    
    # Remove the import line
    content = content.replace('import { serve } from "https://deno.land/std@0.168.0/http/server.ts"\n', '')
    
    # Replace serve( with Deno.serve(
    content = content.replace('serve(async (req) => {', 'Deno.serve(async (req) => {')
    
    with open(file, 'w') as f:
        f.write(content)
