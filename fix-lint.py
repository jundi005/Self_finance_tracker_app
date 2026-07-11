import os

files_to_fix = [
    'supabase/functions/telegram-webhook/index.ts',
    'supabase/functions/cron-schedule-reminder/index.ts'
]

for file in files_to_fix:
    with open(file, 'r') as f:
        content = f.read()
    
    if 'declare const Deno: any;' not in content:
        content = 'declare const Deno: any;\n' + content
    
    with open(file, 'w') as f:
        f.write(content)
