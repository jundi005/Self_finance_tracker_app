with open('pages/FinanceTracker.tsx', 'r') as f:
    content = f.read()

content = content.replace(
    "<p className=\"font-semibold text-light-text\">{record.notes || record.category}</p>",
    "<p className=\"font-semibold text-light-text\">{record.notes ? record.notes.replace('#unbudgeted', '').trim() || record.category : record.category}</p>"
)

content = content.replace(
    "<p className=\"text-sm text-medium-text text-center mt-1\">{selectedRecord.notes || selectedRecord.category}</p>",
    "<p className=\"text-sm text-medium-text text-center mt-1\">{selectedRecord.notes ? selectedRecord.notes.replace('#unbudgeted', '').trim() || selectedRecord.category : selectedRecord.category}</p>"
)

with open('pages/FinanceTracker.tsx', 'w') as f:
    f.write(content)
