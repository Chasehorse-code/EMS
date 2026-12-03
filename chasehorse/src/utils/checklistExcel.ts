import * as XLSX from 'xlsx';
import type { TaskCategory } from '@/types';

export const TASK_CATEGORIES: TaskCategory[] = [
  'Shelf audit',
  'Site survey',
  'Signage check',
  'Equipment inspection',
  'Delivery proof',
];

export interface ChecklistDraftItem {
  id: string;
  label: string;
  required: boolean;
  requiresPhoto: boolean;
  requiresText?: boolean;
}

export interface ParsedChecklistReport {
  fileName: string;
  sheetName: string;
  suggestedName: string;
  suggestedCategory?: TaskCategory;
  totalRowsScanned: number;
  skippedEmptyRows: number;
  duplicateRowsRemoved: number;
  warnings: string[];
  items: ChecklistDraftItem[];
}

const LABEL_HEADER_ALIASES = [
  'step description',
  'checklist item',
  'verification step',
  'item description',
  'description',
  'step',
  'item',
  'label',
  'title',
  'task',
  'check',
  'question',
  'requirement',
  'verification',
  'activity',
];

const REQUIRED_HEADER_ALIASES = ['required', 'mandatory', 'is_required', 'is required', 'must', 'compulsory'];
const PHOTO_HEADER_ALIASES = [
  'photo',
  'photo proof',
  'requires photo',
  'requires_photo',
  'photo required',
  'photo_required',
  'image',
  'camera',
  'evidence photo',
];
const TEXT_HEADER_ALIASES = [
  'text',
  'text note',
  'requires text',
  'requires_text',
  'text required',
  'notes',
  'note',
  'remarks',
  'comment',
];
const NAME_HEADER_ALIASES = ['template name', 'template', 'checklist name'];
const CATEGORY_HEADER_ALIASES = ['category', 'task category', 'type'];

function normalizeCell(val: unknown): string {
  return String(val ?? '').trim();
}

function normalizeHeader(val: unknown): string {
  return normalizeCell(val).toLowerCase().replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ');
}

function findColumnIndex(headers: string[], aliases: string[]): number {
  for (const alias of aliases) {
    const exact = headers.findIndex((h) => h === alias);
    if (exact !== -1) return exact;
  }
  for (const alias of aliases) {
    const partial = headers.findIndex((h) => h.includes(alias));
    if (partial !== -1) return partial;
  }
  return -1;
}

function parseBooleanCell(raw: unknown, defaultValue: boolean): boolean {
  const s = normalizeHeader(raw);
  if (!s) return defaultValue;
  if (['yes', 'y', 'true', '1', 'required', 'mandatory', 'photo', 'check', 'checked', '✓', '✔'].includes(s)) {
    return true;
  }
  if (['no', 'n', 'false', '0', 'optional', 'none', 'na', 'n/a', '-', 'skip'].includes(s)) {
    return false;
  }
  return defaultValue;
}

function matchCategory(raw: string): TaskCategory | undefined {
  const norm = normalizeHeader(raw);
  if (!norm) return undefined;
  return TASK_CATEGORIES.find((cat) => normalizeHeader(cat) === norm || norm.includes(normalizeHeader(cat)));
}

function cleanSuggestedName(fileName: string): string {
  const base = fileName.replace(/\.(xlsx|xls|csv|ods)$/i, '');
  const spaced = base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return spaced ? spaced.slice(0, 120) : 'Imported Checklist';
}

/**
 * Parses and validates an uploaded Excel (.xlsx / .xls) or CSV verification checklist sheet.
 * Supports header-based columns as well as simple headerless lists.
 */
export async function parseChecklistSpreadsheet(file: File): Promise<ParsedChecklistReport> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });

  const sheetName = workbook.SheetNames.find((name) => {
    const sheet = workbook.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    return rows.some((r) => Array.isArray(r) && r.some((cell) => normalizeCell(cell) !== ''));
  });

  if (!sheetName) {
    throw new Error('The uploaded spreadsheet is empty. Add verification steps and try again.');
  }

  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  const nonEmptyRows = rawRows.filter((row) => Array.isArray(row) && row.some((c) => normalizeCell(c) !== ''));

  if (nonEmptyRows.length === 0) {
    throw new Error('No checklist rows found in this file.');
  }

  const firstRowHeaders = nonEmptyRows[0].map(normalizeHeader);
  let labelIdx = findColumnIndex(firstRowHeaders, LABEL_HEADER_ALIASES);
  let requiredIdx = findColumnIndex(firstRowHeaders, REQUIRED_HEADER_ALIASES);
  let photoIdx = findColumnIndex(firstRowHeaders, PHOTO_HEADER_ALIASES);
  let textIdx = findColumnIndex(firstRowHeaders, TEXT_HEADER_ALIASES);
  const nameIdx = findColumnIndex(firstRowHeaders, NAME_HEADER_ALIASES);
  const categoryIdx = findColumnIndex(firstRowHeaders, CATEGORY_HEADER_ALIASES);

  const hasHeader =
    labelIdx !== -1 || requiredIdx !== -1 || photoIdx !== -1 || textIdx !== -1 || nameIdx !== -1 || categoryIdx !== -1;

  if (labelIdx === -1) {
    // Fallback: pick first column with text values
    labelIdx = 0;
  }
  if (!hasHeader && nonEmptyRows[0].length >= 2 && requiredIdx === -1) {
    requiredIdx = 1;
  }
  if (!hasHeader && nonEmptyRows[0].length >= 3 && photoIdx === -1) {
    photoIdx = 2;
  }
  if (!hasHeader && nonEmptyRows[0].length >= 4 && textIdx === -1) {
    textIdx = 3;
  }

  const dataRows = hasHeader ? rawRows.slice(rawRows.indexOf(nonEmptyRows[0]) + 1) : rawRows;
  const warnings: string[] = [];
  const items: ChecklistDraftItem[] = [];
  const seenLabels = new Set<string>();

  let skippedEmptyRows = 0;
  let duplicateRowsRemoved = 0;
  let truncatedCount = 0;
  let detectedName = '';
  let detectedCategory: TaskCategory | undefined;

  dataRows.forEach((row, idx) => {
    if (!Array.isArray(row)) return;
    let label = normalizeCell(row[labelIdx]);
    if (!label) {
      if (row.some((c) => normalizeCell(c) !== '')) {
        skippedEmptyRows += 1;
      } else {
        skippedEmptyRows += 1;
      }
      return;
    }

    if (nameIdx !== -1 && !detectedName) {
      const candidateName = normalizeCell(row[nameIdx]);
      if (candidateName) detectedName = candidateName.slice(0, 255);
    }
    if (categoryIdx !== -1 && !detectedCategory) {
      detectedCategory = matchCategory(normalizeCell(row[categoryIdx]));
    }

    if (label.length > 500) {
      label = label.slice(0, 500);
      truncatedCount += 1;
    }

    const dedupeKey = label.toLowerCase();
    if (seenLabels.has(dedupeKey)) {
      duplicateRowsRemoved += 1;
      return;
    }
    seenLabels.add(dedupeKey);

    const required = requiredIdx !== -1 ? parseBooleanCell(row[requiredIdx], true) : true;
    const requiresPhoto = photoIdx !== -1 ? parseBooleanCell(row[photoIdx], false) : false;
    const requiresText = textIdx !== -1 ? parseBooleanCell(row[textIdx], false) : false;

    items.push({
      id: `xl-${Date.now()}-${idx}`,
      label,
      required,
      requiresPhoto,
      requiresText,
    });
  });

  if (items.length === 0) {
    throw new Error(
      'No valid checklist steps were found. Put checklist descriptions in the first column or under a "Step Description" header.'
    );
  }

  if (duplicateRowsRemoved > 0) {
    warnings.push(`Removed ${duplicateRowsRemoved} duplicate step${duplicateRowsRemoved === 1 ? '' : 's'}.`);
  }
  if (truncatedCount > 0) {
    warnings.push(`${truncatedCount} step description${truncatedCount === 1 ? ' was' : 's were'} trimmed to 500 characters.`);
  }
  if (!hasHeader) {
    warnings.push('No header row detected — imported Column A as steps (Column B = Required, Column C = Photo Proof).');
  }

  return {
    fileName: file.name,
    sheetName,
    suggestedName: detectedName || cleanSuggestedName(file.name),
    suggestedCategory: detectedCategory,
    totalRowsScanned: dataRows.length,
    skippedEmptyRows,
    duplicateRowsRemoved,
    warnings,
    items,
  };
}

/**
 * Generates and triggers download of a ready-to-fill sample Excel checklist template (.xlsx).
 */
export function downloadSampleChecklistExcel(): void {
  const sampleRows = [
    {
      'Step Description': 'Capture front entrance & signage photo',
      'Required (Yes/No)': 'Yes',
      'Photo Proof (Yes/No)': 'Yes',
      'Text Note (Yes/No)': 'No',
    },
    {
      'Step Description': 'Verify shelf placement and stock count',
      'Required (Yes/No)': 'Yes',
      'Photo Proof (Yes/No)': 'Yes',
      'Text Note (Yes/No)': 'Yes',
    },
    {
      'Step Description': 'Record temperature gauge reading',
      'Required (Yes/No)': 'Yes',
      'Photo Proof (Yes/No)': 'No',
      'Text Note (Yes/No)': 'Yes',
    },
    {
      'Step Description': 'Confirm competitor display notes (optional)',
      'Required (Yes/No)': 'No',
      'Photo Proof (Yes/No)': 'No',
      'Text Note (Yes/No)': 'Yes',
    },
  ];

  const guideRows = [
    { Column: 'Step Description', Accepted: 'Any text up to 500 characters', Notes: 'Required for every checklist step' },
    { Column: 'Required (Yes/No)', Accepted: 'Yes / No / True / False / 1 / 0', Notes: 'Defaults to Yes if blank' },
    { Column: 'Photo Proof (Yes/No)', Accepted: 'Yes / No / True / False / 1 / 0', Notes: 'Defaults to No if blank' },
    { Column: 'Text Note (Yes/No)', Accepted: 'Yes / No / True / False / 1 / 0', Notes: 'Allows field worker to enter remarks/details; defaults to No' },
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [{ wch: 48 }, { wch: 20 }, { wch: 22 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Checklist');

  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 24 }, { wch: 36 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Instructions');

  XLSX.writeFile(wb, 'chasehorse-checklist-template.xlsx');
}
