import re

with open('pages/FinanceTracker.tsx', 'r') as f:
    content = f.read()

old_code = """        const recordData = {
            type,
            category: type === 'income' ? 'Pemasukan' : category,
            amount: Number(amount),
            notes: finalNotes,
            wallet_account_id: walletAccountId,
            user_id: user.id,
        };"""

new_code = """        const recordData = {
            type,
            category: type === 'income' ? 'Pemasukan' : category,
            amount: Number(amount),
            notes: finalNotes,
            wallet_account_id: walletAccountId,
            user_id: user.id,
            date: new Date().toLocaleDateString('en-CA'),
        };"""

if old_code in content:
    content = content.replace(old_code, new_code)
    with open('pages/FinanceTracker.tsx', 'w') as f:
        f.write(content)
    print("Fixed date in FinanceTracker.tsx")
else:
    print("Could not find code block")
