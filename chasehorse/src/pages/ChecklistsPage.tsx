import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Camera, FileSpreadsheet, FileText, Plus, Trash2 } from 'lucide-react';
import { api } from '@/api';
import { useAsync } from '@/hooks/useAsync';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/context/ToastContext';
import { PageHeader, Card, CardHeader } from '@/components/ui/Card';
import { Async, Notice } from '@/components/ui/States';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextField } from '@/components/ui/Fields';
import { ExcelChecklistImporter } from '@/components/checklists/ExcelChecklistImporter';
import { TASK_CATEGORIES, type ChecklistDraftItem, type ParsedChecklistReport } from '@/utils/checklistExcel';
import { formatDate } from '@/utils/format';
import type { ChecklistTemplate, TaskCategory } from '@/types';

let itemCounter = 0;
const newItemId = () => `n${++itemCounter}`;

export function ChecklistsPage() {
  const { can } = useRole();
  const { notify } = useToast();
  const state = useAsync(() => api.listChecklists(), []);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ChecklistTemplate | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  // Excel import modal state
  const [importOpen, setImportOpen] = useState(false);
  const [importName, setImportName] = useState('');
  const [importCategory, setImportCategory] = useState<TaskCategory>('Shelf audit');
  const [importItems, setImportItems] = useState<ChecklistDraftItem[]>([]);
  const [importReport, setImportReport] = useState<ParsedChecklistReport | null>(null);
  const [importNameError, setImportNameError] = useState<string | undefined>();
  const [importItemsError, setImportItemsError] = useState<string | undefined>();
  const [importing, setImporting] = useState(false);

  const editable = can('editChecklists');

  const list = state.data;

  // Select the first template once loaded.
  useEffect(() => {
    if (list && !activeId && list.length) setActiveId(list[0].id);
  }, [list, activeId]);

  // Load the selected template into the editor when it changes.
  useEffect(() => {
    if (!list || !activeId) return;
    const found = list.find((t) => t.id === activeId);
    if (found) {
      setDraft(structuredClone(found));
      setDirty(false);
    }
  }, [list, activeId]);

  function update(patch: Partial<ChecklistTemplate>) {
    setDraft((d) => (d ? { ...d, ...patch } : d));
    setDirty(true);
  }

  function updateItem(id: string, patch: Partial<ChecklistTemplate['items'][number]>) {
    if (!draft) return;
    update({ items: draft.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  }

  function move(index: number, dir: -1 | 1) {
    if (!draft) return;
    const items = [...draft.items];
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    update({ items });
  }

  function startNew() {
    const id = `cl-new-${Date.now()}`;
    setActiveId(id);
    setDraft({ id, name: 'New checklist', category: 'Shelf audit', items: [{ id: newItemId(), label: '', required: true, requiresPhoto: false, requiresText: false }], updatedAt: new Date().toISOString() });
    setDirty(true);
  }

  function openExcelImport() {
    setImportName('');
    setImportCategory('Shelf audit');
    setImportItems([]);
    setImportReport(null);
    setImportNameError(undefined);
    setImportItemsError(undefined);
    setImportOpen(true);
  }

  async function saveImportedExcel() {
    const cleanName = importName.trim();
    const validItems = importItems.filter((i) => i.label.trim());
    setImportNameError(cleanName ? undefined : 'Enter a template name.');
    setImportItemsError(validItems.length ? undefined : 'Upload an Excel/CSV file with at least one verification step.');
    if (!cleanName || validItems.length === 0) return;

    setImporting(true);
    try {
      const created = await api.createChecklist({
        name: cleanName,
        category: importCategory,
        items: validItems.map((item, idx) => ({
          label: item.label.trim(),
          required: item.required,
          requiresPhoto: item.requiresPhoto,
          requiresText: Boolean(item.requiresText),
          sortOrder: idx + 1,
        })),
      });
      notify(`Checklist template "${created.name}" saved to database.`, 'success');
      setImportOpen(false);
      setActiveId(created.id);
      state.reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save checklist template.', 'danger');
    } finally {
      setImporting(false);
    }
  }

  async function save() {
    if (!draft) return;
    const cleaned = { ...draft, name: draft.name.trim() || 'Untitled checklist', items: draft.items.filter((i) => i.label.trim()) };
    if (cleaned.items.length === 0) {
      notify('Add at least one checklist item before saving.', 'info');
      return;
    }
    const isNew = cleaned.id.startsWith('cl-new-') || !(list ?? []).some((t) => t.id === cleaned.id);
    setBusy(true);
    try {
      const saved = isNew
        ? await api.createChecklist({
            name: cleaned.name,
            category: cleaned.category,
            items: cleaned.items.map((it, idx) => ({
              label: it.label.trim(),
              required: it.required,
              requiresPhoto: it.requiresPhoto,
              requiresText: Boolean(it.requiresText),
              sortOrder: idx + 1,
            })),
          })
        : await api.saveChecklist(cleaned);
      notify(`Checklist template "${saved.name}" saved to database.`, 'success');
      setActiveId(saved.id);
      setDirty(false);
      state.reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save checklist template.', 'danger');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Checklist Templates"
        description="Configure the steps and photo requirements employees must complete for each task category, or import templates from Excel."
        actions={
          editable ? (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Button variant="secondary" icon={<FileSpreadsheet size={16} />} onClick={openExcelImport}>
                Import Excel
              </Button>
              <Button icon={<Plus size={16} />} onClick={startNew}>
                New template
              </Button>
            </div>
          ) : undefined
        }
      />

      <Async state={state} skeletonLines={6}>
        {(templates) => (
          <div className="grid grid--checklists">
            <Card aria-labelledby="tpl-list">
              <CardHeader id="tpl-list" title="Templates" />
              <ul className="tpl-list">
                {[...templates, ...(draft && !templates.some((t) => t.id === draft.id) ? [draft] : [])].map((t) => (
                  <li key={t.id}>
                    <button type="button" className={`tpl ${t.id === activeId ? 'tpl--on' : ''}`} aria-pressed={t.id === activeId} onClick={() => setActiveId(t.id)}>
                      <span className="cell-title">{t.name}</span>
                      <span className="cell-sub">{t.category} · {t.items.length} items · {formatDate(t.updatedAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>

            <Card aria-labelledby="tpl-edit">
              <CardHeader id="tpl-edit" title="Edit template" subtitle={dirty ? 'Unsaved changes' : 'All changes saved'} />
              {!draft ? (
                <p className="muted">Select a template.</p>
              ) : (
                <div className="form">
                  <div className="form__row">
                    <TextField label="Template name" value={draft.name} disabled={!editable} onChange={(e) => update({ name: e.target.value })} />
                    <SelectField label="Category" value={draft.category} disabled={!editable} onChange={(e) => update({ category: e.target.value as TaskCategory })}>
                      {TASK_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                    </SelectField>
                  </div>

                  <fieldset className="items" disabled={!editable}>
                    <legend className="field__label">Checklist items</legend>
                    {draft.items.map((it, idx) => (
                      <div key={it.id} className="item-row">
                        <span className="item-row__n" aria-hidden>{idx + 1}</span>
                        <div className="item-row__label">
                          <label htmlFor={`item-${it.id}`} className="sr-only">Item {idx + 1} description</label>
                          <input id={`item-${it.id}`} className="input" value={it.label} placeholder="Describe the step" onChange={(e) => updateItem(it.id, { label: e.target.value })} />
                        </div>
                        <label className="check check--compact">
                          <input type="checkbox" checked={it.required} onChange={(e) => updateItem(it.id, { required: e.target.checked })} />
                          <span>Required</span>
                        </label>
                        <label className="check check--compact">
                          <input type="checkbox" checked={it.requiresPhoto} onChange={(e) => updateItem(it.id, { requiresPhoto: e.target.checked })} />
                          <span><Camera size={13} aria-hidden /> Photo</span>
                        </label>
                        <label className="check check--compact">
                          <input type="checkbox" checked={Boolean(it.requiresText)} onChange={(e) => updateItem(it.id, { requiresText: e.target.checked })} />
                          <span><FileText size={13} aria-hidden /> Text</span>
                        </label>
                        <div className="item-row__btns">
                          <button type="button" className="icon-btn" onClick={() => move(idx, -1)} disabled={idx === 0} aria-label={`Move item ${idx + 1} up`}><ArrowUp size={16} aria-hidden /></button>
                          <button type="button" className="icon-btn" onClick={() => move(idx, 1)} disabled={idx === draft.items.length - 1} aria-label={`Move item ${idx + 1} down`}><ArrowDown size={16} aria-hidden /></button>
                          <button type="button" className="icon-btn icon-btn--danger" onClick={() => update({ items: draft.items.filter((x) => x.id !== it.id) })} aria-label={`Remove item ${idx + 1}`}><Trash2 size={16} aria-hidden /></button>
                        </div>
                      </div>
                    ))}
                    <Button size="sm" icon={<Plus size={14} />} onClick={() => update({ items: [...draft.items, { id: newItemId(), label: '', required: true, requiresPhoto: false, requiresText: false }] })}>Add item</Button>
                  </fieldset>

                  <div className="form__actions">
                    <Button variant="primary" disabled={!editable || !dirty || busy} onClick={save}>Save template</Button>
                    <Button variant="ghost" disabled={!dirty} onClick={() => { const orig = templates.find((t) => t.id === draft.id); if (orig) { setDraft(structuredClone(orig)); setDirty(false); } else { setActiveId(templates[0]?.id ?? null); } }}>Discard changes</Button>
                  </div>
                  {!editable && <Notice>Your role can view but not edit checklists.</Notice>}
                </div>
              )}
            </Card>
          </div>
        )}
      </Async>

      <Dialog
        open={importOpen}
        onClose={() => !importing && setImportOpen(false)}
        title="Import Checklist Template from Excel"
        footer={
          <div className="btn-row btn-row--end" style={{ width: '100%' }}>
            <Button variant="ghost" onClick={() => setImportOpen(false)} disabled={importing}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={importing || importItems.length === 0}
              onClick={() => void saveImportedExcel()}
            >
              {importing ? 'Saving Template…' : 'Save Template to Database'}
            </Button>
          </div>
        }
      >
        <ExcelChecklistImporter
          templateName={importName}
          onTemplateNameChange={(val) => {
            setImportName(val);
            setImportNameError(undefined);
          }}
          category={importCategory}
          onCategoryChange={setImportCategory}
          showCategorySelect={true}
          items={importItems}
          onItemsChange={(next) => {
            setImportItems(next);
            setImportItemsError(undefined);
          }}
          report={importReport}
          onReportChange={setImportReport}
          nameError={importNameError}
          itemsError={importItemsError}
          disabled={importing}
        />
      </Dialog>
    </>
  );
}
