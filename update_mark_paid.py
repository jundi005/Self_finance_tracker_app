import re

with open('pages/DebtTracker.tsx', 'r') as f:
    content = f.read()

old_btn = """                                                    <button 
                                                        onClick={() => handleMarkPaid(debt.id)}
                                                        className="px-4 py-2 bg-primary/10 text-primary-light hover:bg-primary/20 border border-primary/20 rounded-lg font-medium transition-all text-sm shadow-sm"
                                                    >
                                                        Tandai Lunas
                                                    </button>"""

new_btn = """                                                    <button 
                                                        onClick={() => {
                                                            setShowPaymentForm(true);
                                                            setPaymentAmount(debt.remaining_amount);
                                                            setDebtToDelete(null);
                                                        }}
                                                        className="px-4 py-2 bg-primary/10 text-primary-light hover:bg-primary/20 border border-primary/20 rounded-lg font-medium transition-all text-sm shadow-sm"
                                                    >
                                                        Tandai Lunas
                                                    </button>"""

content = content.replace(old_btn, new_btn)

with open('pages/DebtTracker.tsx', 'w') as f:
    f.write(content)

print("done")
