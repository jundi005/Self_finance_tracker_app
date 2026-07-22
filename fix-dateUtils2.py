import re

with open('lib/dateUtils.ts', 'r') as f:
    content = f.read()

old_getFormattedDate = """export const getFormattedDate = (dateInput: string | Date, style: 'full' | 'long' | 'medium' | 'short' = 'full'): string => {
    const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;"""

new_getFormattedDate = """export const getFormattedDate = (dateInput: string | Date, style: 'full' | 'long' | 'medium' | 'short' = 'full'): string => {
    let date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (typeof dateInput === 'string' && dateInput.length === 10 && dateInput.indexOf('-') === 4) {
        const parts = dateInput.split('-');
        date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    }"""

old_getShortDateLabel = """export const getShortDateLabel = (dateInput: string | Date): string => {
    const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;"""

new_getShortDateLabel = """export const getShortDateLabel = (dateInput: string | Date): string => {
    let date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (typeof dateInput === 'string' && dateInput.length === 10 && dateInput.indexOf('-') === 4) {
        const parts = dateInput.split('-');
        date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    }"""


if old_getFormattedDate in content:
    content = content.replace(old_getFormattedDate, new_getFormattedDate)
if old_getShortDateLabel in content:
    content = content.replace(old_getShortDateLabel, new_getShortDateLabel)

with open('lib/dateUtils.ts', 'w') as f:
    f.write(content)
print("done")
