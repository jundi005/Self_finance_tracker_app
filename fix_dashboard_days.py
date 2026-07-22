import re

with open('pages/Dashboard.tsx', 'r') as f:
    content = f.read()

old_code = "thirtyDaysAgoDate.setDate(thirtyDaysAgoDate.getDate() - 30);"
new_code = "thirtyDaysAgoDate.setDate(thirtyDaysAgoDate.getDate() - 45);"

if old_code in content:
    content = content.replace(old_code, new_code)
    with open('pages/Dashboard.tsx', 'w') as f:
        f.write(content)
    print("Fixed thirtyDaysAgoDate in Dashboard")
else:
    print("Could not find thirtyDaysAgoDate line")
