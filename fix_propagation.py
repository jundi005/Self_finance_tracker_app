with open('pages/DebtTracker.tsx', 'r') as f:
    content = f.read()

old_bayar = """                                                    <button 
                                                        onClick={() => {
                                                            setShowPaymentForm(!showPaymentForm);
                                                            setPaymentAmount('');
                                                            setDebtToDelete(null);
                                                        }}"""
new_bayar = """                                                    <button 
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setShowPaymentForm(!showPaymentForm);
                                                            setPaymentAmount('');
                                                            setDebtToDelete(null);
                                                        }}"""

old_lunas = """                                                    <button 
                                                        onClick={() => {
                                                            setShowPaymentForm(true);
                                                            setPaymentAmount(debt.remaining_amount);
                                                            setDebtToDelete(null);
                                                        }}"""
new_lunas = """                                                    <button 
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setShowPaymentForm(true);
                                                            setPaymentAmount(debt.remaining_amount);
                                                            setDebtToDelete(null);
                                                        }}"""

old_hapus = """                                                <button 
                                                    onClick={() => {
                                                        setDebtToDelete(debt.id);
                                                        setShowPaymentForm(false);
                                                    }}"""
new_hapus = """                                                <button 
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setDebtToDelete(debt.id);
                                                        setShowPaymentForm(false);
                                                    }}"""

content = content.replace(old_bayar, new_bayar)
content = content.replace(old_lunas, new_lunas)
content = content.replace(old_hapus, new_hapus)

# Also stop propagation on the payment form and the confirm delete buttons
old_confirm = """                                                    <button 
                                                        onClick={confirmDelete}"""
new_confirm = """                                                    <button 
                                                        onClick={(e) => { e.stopPropagation(); confirmDelete(); }}"""
content = content.replace(old_confirm, new_confirm)

old_batal_hapus = """                                                    <button 
                                                        onClick={() => setDebtToDelete(null)}"""
new_batal_hapus = """                                                    <button 
                                                        onClick={(e) => { e.stopPropagation(); setDebtToDelete(null); }}"""
content = content.replace(old_batal_hapus, new_batal_hapus)

old_form = """                                                    <form onSubmit={handlePartialPayment} className="flex flex-col gap-3 bg-slate-800/30 p-4 rounded-xl border border-slate-700/30">"""
new_form = """                                                    <form onSubmit={handlePartialPayment} onClick={e => e.stopPropagation()} className="flex flex-col gap-3 bg-slate-800/30 p-4 rounded-xl border border-slate-700/30">"""
content = content.replace(old_form, new_form)

with open('pages/DebtTracker.tsx', 'w') as f:
    f.write(content)

print("done")
