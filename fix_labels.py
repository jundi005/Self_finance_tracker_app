with open('pages/DebtTracker.tsx', 'r') as f:
    content = f.read()

old_label1 = """                                    <label htmlFor="addToFinance" className="text-sm text-medium-text cursor-pointer">
                                        Tambahkan transaksi ini di riwayat Finance?
                                    </label>"""
new_label1 = """                                    <label htmlFor="addToFinance" className="text-sm text-medium-text cursor-pointer">
                                        Tambahkan {type === 'receivable' ? 'pengeluaran piutang' : 'pemasukan hutang'} {personName ? `ke/dari ${personName}` : 'ini'} di finance?
                                    </label>"""

old_label2 = """                                                            <label htmlFor={`paymentAddToFinance-${debt.id}`} className="text-sm text-medium-text cursor-pointer">
                                                                Tambahkan transaksi ini di riwayat Finance?
                                                            </label>"""
new_label2 = """                                                            <label htmlFor={`paymentAddToFinance-${debt.id}`} className="text-sm text-medium-text cursor-pointer">
                                                                Tambahkan {debt.type === 'receivable' ? 'pemasukan piutang' : 'pengeluaran hutang'} {debt.person_name} di finance?
                                                            </label>"""

content = content.replace(old_label1, new_label1)
content = content.replace(old_label2, new_label2)

with open('pages/DebtTracker.tsx', 'w') as f:
    f.write(content)
