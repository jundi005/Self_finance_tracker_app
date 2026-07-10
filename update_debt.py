import re

with open('pages/DebtTracker.tsx', 'r') as f:
    content = f.read()

# Add state variables
old_state = "const [paymentAmount, setPaymentAmount] = useState<number | ''>('');\n    const [showPaymentForm, setShowPaymentForm] = useState(false);"
new_state = "const [paymentAmount, setPaymentAmount] = useState<number | ''>('');\n    const [showPaymentForm, setShowPaymentForm] = useState(false);\n    const [addToFinance, setAddToFinance] = useState(false);\n    const [paymentAddToFinance, setPaymentAddToFinance] = useState(false);\n    const [paymentWalletAccountId, setPaymentWalletAccountId] = useState<string>('');"
content = content.replace(old_state, new_state)

old_init = "if (accountsRes.data.length > 0) {\n                    setWalletAccountId(accountsRes.data[0].id);\n                }"
new_init = "if (accountsRes.data.length > 0) {\n                    setWalletAccountId(accountsRes.data[0].id);\n                    setPaymentWalletAccountId(accountsRes.data[0].id);\n                }"
content = content.replace(old_init, new_init)

add_debt_old = """            // Create finance record
            // If type is 'receivable' (Piutang - I lend money), it's an expense
            // If type is 'payable' (Hutang - I borrow money), it's an income
            const financeType = type === 'receivable' ? 'expense' : 'income';
            const financeRecord = {
                date: new Date().toLocaleDateString('en-CA'),
                type: financeType,
                category: 'Debt',
                amount: Number(amount),
                notes: `${type === 'receivable' ? 'Piutang ke' : 'Hutang dari'} ${personName} ${notes ? '- ' + notes : ''}`,
                wallet_account_id: walletAccountId,
                user_id: user.id,
            };

            const { error: financeError } = await supabase.from('finance_records').insert(financeRecord);
            if (financeError) console.error("Error adding finance record:", financeError);

            // Update wallet balance
            const accountToUpdate = accounts.find(acc => acc.id === walletAccountId);
            if (accountToUpdate) {
                const newBalance = financeType === 'income' ? accountToUpdate.balance + Number(amount) : accountToUpdate.balance - Number(amount);
                const { error: accountError } = await supabase.from('wallet_accounts').update({ balance: newBalance }).eq('id', walletAccountId);
                if (accountError) console.error("Error updating balance:", accountError);
                else setAccounts(prev => prev.map(acc => acc.id === walletAccountId ? { ...acc, balance: newBalance } : acc));
            }"""

add_debt_new = """            if (addToFinance && walletAccountId) {
                const financeType = type === 'receivable' ? 'expense' : 'income';
                const financeRecord = {
                    date: new Date().toLocaleDateString('en-CA'),
                    type: financeType,
                    category: 'Debt',
                    amount: Number(amount),
                    notes: `${type === 'receivable' ? 'Piutang ke' : 'Hutang dari'} ${personName} ${notes ? '- ' + notes : ''}`,
                    wallet_account_id: walletAccountId,
                    user_id: user.id,
                };
                const { error: financeError } = await supabase.from('finance_records').insert(financeRecord);
                if (financeError) console.error("Error adding finance record:", financeError);
                const accountToUpdate = accounts.find(acc => acc.id === walletAccountId);
                if (accountToUpdate) {
                    const newBalance = financeType === 'income' ? accountToUpdate.balance + Number(amount) : accountToUpdate.balance - Number(amount);
                    const { error: accountError } = await supabase.from('wallet_accounts').update({ balance: newBalance }).eq('id', walletAccountId);
                    if (accountError) console.error("Error updating balance:", accountError);
                    else setAccounts(prev => prev.map(acc => acc.id === walletAccountId ? { ...acc, balance: newBalance } : acc));
                }
            }"""

content = content.replace(add_debt_old, add_debt_new)

partial_old = """        if (!error) {
            setDebts(debts.map(d => d.id === selectedDebt.id ? { ...d, remaining_amount: newRemaining, status } : d));
            setShowPaymentForm(false);
            setSelectedDebt(null);
            setPaymentAmount('');"""

partial_new = """        if (!error) {
            if (paymentAddToFinance && paymentWalletAccountId) {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    const financeType = selectedDebt.type === 'receivable' ? 'income' : 'expense';
                    const financeRecord = {
                        date: new Date().toLocaleDateString('en-CA'),
                        type: financeType,
                        category: 'Debt',
                        amount: Number(paymentAmount),
                        notes: `Pembayaran ${selectedDebt.type === 'receivable' ? 'Piutang dari' : 'Hutang ke'} ${selectedDebt.person_name}`,
                        wallet_account_id: paymentWalletAccountId,
                        user_id: user.id,
                    };
                    const { error: financeError } = await supabase.from('finance_records').insert(financeRecord);
                    if (financeError) console.error("Error adding finance record:", financeError);
                    
                    const accountToUpdate = accounts.find(acc => acc.id === paymentWalletAccountId);
                    if (accountToUpdate) {
                        const newBalance = financeType === 'income' ? accountToUpdate.balance + Number(paymentAmount) : accountToUpdate.balance - Number(paymentAmount);
                        const { error: accountError } = await supabase.from('wallet_accounts').update({ balance: newBalance }).eq('id', paymentWalletAccountId);
                        if (accountError) console.error("Error updating balance:", accountError);
                        else setAccounts(prev => prev.map(acc => acc.id === paymentWalletAccountId ? { ...acc, balance: newBalance } : acc));
                    }
                }
            }

            setDebts(debts.map(d => d.id === selectedDebt.id ? { ...d, remaining_amount: newRemaining, status } : d));
            setShowPaymentForm(false);
            setSelectedDebt(null);
            setPaymentAmount('');"""

content = content.replace(partial_old, partial_new)

with open('pages/DebtTracker.tsx', 'w') as f:
    f.write(content)

print("done")
