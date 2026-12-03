import { useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  downloadSampleChecklistExcel,
  parseChecklistSpreadsheet,
  TASK_CATEGORIES,
  type ChecklistDraftItem,
  type ParsedChecklistReport,
} from '@/utils/checklistExcel';
import type { TaskCategory } from '@/types';

interface ExcelChecklistImporterProps {
  templateName: string;
  onTemplateNameChange: (name: string) => void;
  category: TaskCategory;
  onCategoryChange?: (category: TaskCategory) => void;
  showCategorySelect?: boolean;
  items: ChecklistDraftItem[];
  onItemsChange: (items: ChecklistDraftItem[]) => void;
  report: ParsedChecklistReport | null;
  onReportChange: (report: ParsedChecklistReport | null) => void;
  onSaveToDatabase?: () => Promise<void> | void;
  savingToDatabase?: boolean;
  savedTemplateId?: string | null;
  saveToDbChecked?: boolean;
  onSaveToDbCheckedChange?: (checked: boolean) => void;
  nameError?: string;
  itemsError?: string;
  disabled?: boolean;
}

export function ExcelChecklistImporter({
  templateName,
  onTemplateNameChange,
  category,
  onCategoryChange,
  showCategorySelect = false,
  items,
  onItemsChange,
  report,
  onReportChange,
  onSaveToDatabase,
  savingToDatabase = false,
  savedTemplateId = null,
  saveToDbChecked,
  onSaveToDbCheckedChange,
  nameError,
  itemsError,
  disabled = false,
}: ExcelChecklistImporterProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);

  const handleFile = async (file: File) => {
    setParseError(null);
    setParsing(true);
    try {
      const parsed = await parseChecklistSpreadsheet(file);
      onReportChange(parsed);
      onItemsChange(parsed.items);
      if (!templateName.trim() || (report && templateName.trim() === report.suggestedName)) {
        onTemplateNameChange(parsed.suggestedName);
      }
      if (parsed.suggestedCategory && onCategoryChange) {
        onCategoryChange(parsed.suggestedCategory);
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Could not read that Excel/CSV file.');
    } finally {
      setParsing(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (disabled || parsing) return;
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const updateItem = (id: string, patch: Partial<ChecklistDraftItem>) => {
    onItemsChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeItem = (id: string) => {
    if (items.length <= 1) return;
    onItemsChange(items.filter((item) => item.id !== id));
  };

  const addItem = () => {
    onItemsChange([
      ...items,
      {
        id: `xl-new-${Date.now()}`,
        label: '',
        required: true,
        requiresPhoto: true,
        requiresText: false,
      },
    ]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Upload Dropzone & Sample Download */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        style={{
          border: `1.5px dashed ${dragging ? '#ea580c' : 'var(--color-border, rgba(0,0,0,0.18))'}`,
          borderRadius: '12px',
          padding: '16px',
          background: dragging ? 'rgba(234, 88, 12, 0.05)' : 'var(--surface-2, #f8f7f4)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv,.ods"
          disabled={disabled || parsing}
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = '';
          }}
        />

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(234, 88, 12, 0.12)',
                color: '#c2410c',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <FileSpreadsheet size={20} aria-hidden />
            </div>
            <div>
              <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--color-text, #111315)' }}>
                {report ? `Loaded: ${report.fileName}` : 'Upload Excel / CSV Verification Checklist'}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--muted, #64748b)' }}>
                Supports .xlsx, .xls, or .csv with columns: Step Description, Required (Yes/No), Photo Proof (Yes/No).
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={downloadSampleChecklistExcel}
              disabled={disabled}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <Download size={14} aria-hidden /> Sample Excel
            </button>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => inputRef.current?.click()}
              disabled={disabled || parsing}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <Upload size={14} aria-hidden /> {parsing ? 'Checking file…' : report ? 'Replace File' : 'Upload Excel'}
            </button>
          </div>
        </div>
      </div>

      {parseError && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 12px',
            borderRadius: '8px',
            background: 'rgba(239, 68, 68, 0.08)',
            color: '#b91c1c',
            fontSize: '0.82rem',
          }}
        >
          <AlertTriangle size={16} aria-hidden />
          <span>{parseError}</span>
        </div>
      )}

      {/* Template Check Status */}
      {report && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: '10px',
            background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.22)',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            fontSize: '0.8rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#047857', fontWeight: 600 }}>
            <CheckCircle2 size={15} aria-hidden />
            <span>
              Template verified from sheet "{report.sheetName}": {items.length} checklist step{items.length === 1 ? '' : 's'} ready
              {report.skippedEmptyRows > 0 ? ` (${report.skippedEmptyRows} blank row${report.skippedEmptyRows === 1 ? '' : 's'} skipped)` : ''}.
            </span>
          </div>
          {report.warnings.map((w, i) => (
            <div key={i} style={{ color: '#92400e', paddingLeft: '21px' }}>
              Note: {w}
            </div>
          ))}
        </div>
      )}

      {/* Template Name + Category + Save Option (shown once items are loaded or available) */}
      {(report || items.length > 0) && (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: showCategorySelect ? 'repeat(auto-fit, minmax(220px, 1fr))' : '1fr',
              gap: '10px',
              padding: '12px',
              borderRadius: '10px',
              border: '1px solid var(--color-border, rgba(0,0,0,0.08))',
              background: 'var(--surface-1, #ffffff)',
            }}
          >
            <label className="field" style={{ margin: 0 }}>
              <span className="field__label">
                Checklist Template Name <span className="field__req">*</span>
              </span>
              <input
                type="text"
                className="input"
                maxLength={255}
                disabled={disabled}
                placeholder="e.g. Cold Storage Daily Audit"
                value={templateName}
                onChange={(e) => onTemplateNameChange(e.target.value)}
              />
              {nameError ? (
                <span className="field__error">{nameError}</span>
              ) : (
                <span className="field__hint">Stored in the database so you can reuse this checklist on future tasks.</span>
              )}
            </label>

            {showCategorySelect && onCategoryChange && (
              <label className="field" style={{ margin: 0 }}>
                <span className="field__label">
                  Category <span className="field__req">*</span>
                </span>
                <select
                  className="input"
                  value={category}
                  disabled={disabled}
                  onChange={(e) => onCategoryChange(e.target.value as TaskCategory)}
                >
                  {TASK_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* Save to DB toggle & action button */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            {typeof saveToDbChecked === 'boolean' && onSaveToDbCheckedChange ? (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={saveToDbChecked}
                  disabled={disabled}
                  onChange={(e) => onSaveToDbCheckedChange(e.target.checked)}
                />
                <span>Save named template to database for future reuse</span>
              </label>
            ) : (
              <span style={{ fontSize: '0.8rem', color: 'var(--muted, #64748b)' }}>
                Review parsed steps below before saving to database.
              </span>
            )}

            {onSaveToDatabase && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {savedTemplateId && (
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#047857', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <CheckCircle2 size={14} aria-hidden /> Saved in DB
                  </span>
                )}
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  disabled={disabled || savingToDatabase || items.length === 0}
                  onClick={() => void onSaveToDatabase()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Save size={14} aria-hidden />
                  {savingToDatabase ? 'Saving Template…' : savedTemplateId ? 'Save Updated Copy' : 'Save Template to Database'}
                </button>
              </div>
            )}
          </div>

          {itemsError && (
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#ef4444' }}>{itemsError}</p>
          )}

          {/* Parsed Items Verification List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '320px', overflowY: 'auto', paddingRight: '2px' }}>
            {items.map((item, idx) => (
              <div
                key={item.id}
                style={{
                  padding: '9px 11px',
                  borderRadius: '10px',
                  border: '1px solid var(--color-border, rgba(0,0,0,0.08))',
                  backgroundColor: 'var(--surface-1, #ffffff)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px',
                }}
              >
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--muted)', minWidth: '22px' }}>
                    #{idx + 1}
                  </span>
                  <input
                    type="text"
                    value={item.label}
                    disabled={disabled}
                    placeholder="Checklist step description"
                    onChange={(e) => updateItem(item.id, { label: e.target.value })}
                    className="input input--sm"
                    style={{ flex: 1 }}
                  />
                  {items.length > 1 && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      disabled={disabled}
                      onClick={() => removeItem(item.id)}
                      style={{ color: '#ef4444', padding: '4px' }}
                      title="Remove step"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', paddingLeft: '30px', fontSize: '0.775rem' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={item.required}
                      disabled={disabled}
                      onChange={(e) => updateItem(item.id, { required: e.target.checked })}
                    />
                    <span>Mandatory Step</span>
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={item.requiresPhoto}
                      disabled={disabled}
                      onChange={(e) => updateItem(item.id, { requiresPhoto: e.target.checked })}
                    />
                    <span>Requires Photo Proof</span>
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(item.requiresText)}
                      disabled={disabled}
                      onChange={(e) => updateItem(item.id, { requiresText: e.target.checked })}
                    />
                    <span>Text Note</span>
                  </label>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={disabled}
            onClick={addItem}
            style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={14} /> Add Step
          </button>
        </>
      )}
    </div>
  );
}
