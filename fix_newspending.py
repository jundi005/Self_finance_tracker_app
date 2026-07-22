import re

with open('pages/Dashboard.tsx', 'r') as f:
    content = f.read()

old_code = "const newSpending = financeDialogType === 'expense' ? prev.budgetVsSpendingData.reduce((s,c)=>s+c.spending,0) + Number(financeAmount) : prev.budgetVsSpendingData.reduce((s,c)=>s+c.spending,0);"
new_code = "const newSpending = financeDialogType === 'expense' && !financeNotes.includes('#unbudgeted') ? prev.budgetVsSpendingData.reduce((s,c)=>s+c.spending,0) + Number(financeAmount) : prev.budgetVsSpendingData.reduce((s,c)=>s+c.spending,0);"

if old_code in content:
    content = content.replace(old_code, new_code)
    with open('pages/Dashboard.tsx', 'w') as f:
        f.write(content)
    print("Fixed newSpending")
else:
    print("Could not find newSpending line")
