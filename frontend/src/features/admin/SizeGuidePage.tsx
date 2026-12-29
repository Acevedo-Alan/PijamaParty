import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type SubmitEvent } from 'react';
import { Link, useParams } from 'react-router';
import { Button } from '../../components/ui/Button.tsx';
import { Field, FieldInput, FieldLabel, FieldTextarea } from '../../components/ui/Field.tsx';
import { useConfirm } from '../../components/ui/useConfirm.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { Feedback, type Notice } from './Feedback.tsx';
import {
  deleteSizeGuide,
  fetchSizeGuide,
  saveSizeGuide,
  type CategoryGuideAnswer,
  type SizeGuide,
  type SizeGuideField,
  sizeGuideKey,
} from './sizeGuideApi.ts';

const messages = esAdmin.sizeGuidePage;

/** The limits of RNF-31.5, so the form never offers more than the server takes. */
const MAX_COLUMNS = 6;
const MAX_ROWS = 20;

/** Columns and rows carry a key of the form's own, so a row keeps its fields when it moves. */
interface Column {
  key: number;
  name: string;
}

interface Row {
  key: number;
  size: string;
  /** By column key, so removing a column needs no change to the rows. */
  values: Record<number, string>;
}

interface Draft {
  columns: Column[];
  rows: Row[];
  note: string;
}

/** The stored guide as the form edits it; a new guide starts with one column and one size to fill. */
function toDraft(guide: SizeGuide | null): Draft {
  if (guide === null) {
    return { columns: [{ key: 0, name: '' }], rows: [{ key: 0, size: '', values: {} }], note: '' };
  }
  const columns = guide.columns.map((name, index) => ({ key: index, name }));
  return {
    columns,
    rows: guide.rows.map((row, index) => ({
      key: index,
      size: row.size,
      values: Object.fromEntries(columns.map((column, index) => [column.key, row.values[index] ?? ''])),
    })),
    note: guide.note ?? '',
  };
}

/** A key none of the items uses yet. */
function newKey(items: { key: number }[]): number {
  return Math.max(-1, ...items.map((item) => item.key)) + 1;
}

function toGuide({ columns, rows, note }: Draft): SizeGuide {
  return {
    columns: columns.map((column) => column.name),
    rows: rows.map((row) => ({ size: row.size, values: columns.map((column) => row.values[column.key] ?? '') })),
    note: note.trim() === '' ? null : note,
  };
}

interface FormProps {
  categoryId: string;
  guide: SizeGuide | null;
  onChanged: (guide: SizeGuide | null) => void;
}

/** The whole guide in one form: column names, one row per size, and the note. Saving replaces the stored guide. */
function SizeGuideForm({ categoryId, guide, onChanged }: FormProps) {
  const id = useId();
  const [draft, setDraft] = useState(() => toDraft(guide));
  const [invalid, setInvalid] = useState<SizeGuideField[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const { ask, dialog } = useConfirm();
  const [busy, setBusy] = useState(false);
  const { columns, rows, note } = draft;

  function load(next: SizeGuide | null) {
    setDraft(toDraft(next));
    setInvalid([]);
  }

  function setColumn(key: number, name: string) {
    setDraft({ ...draft, columns: columns.map((column) => (column.key === key ? { key, name } : column)) });
  }

  function setRow(key: number, change: Partial<Row>) {
    setDraft({ ...draft, rows: rows.map((row) => (row.key === key ? { ...row, ...change } : row)) });
  }

  function moveRow(index: number, step: -1 | 1) {
    const next = [...rows];
    const [row] = next.splice(index, 1);
    if (row !== undefined) {
      next.splice(index + step, 0, row);
    }
    setDraft({ ...draft, rows: next });
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const answer = await saveSizeGuide(categoryId, toGuide(draft));
      switch (answer.status) {
        case 'saved':
          load(answer.guide);
          setNotice({ kind: 'ok', text: esAdmin.saved });
          onChanged(answer.guide);
          break;
        case 'invalid':
          setInvalid(answer.fields);
          setNotice({ kind: 'error', text: messages.invalid });
          break;
        case 'notFound':
          setNotice({ kind: 'error', text: messages.notFound });
          break;
      }
    } catch {
      setNotice({ kind: 'error', text: esAdmin.actionError });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!(await ask({ title: messages.confirmDelete, text: messages.confirmDeleteHint, confirm: messages.delete, cancel: esAdmin.cancel, danger: true }))) {
      return;
    }
    setNotice(null);
    setBusy(true);
    try {
      if (await deleteSizeGuide(categoryId)) {
        load(null);
        setNotice({ kind: 'ok', text: messages.deleted });
        onChanged(null);
      } else {
        setNotice({ kind: 'error', text: messages.notFound });
      }
    } catch {
      setNotice({ kind: 'error', text: esAdmin.actionError });
    } finally {
      setBusy(false);
    }
  }

  /** What labels a column's values: its name, or its place while it has none. */
  function columnName(index: number): string {
    const name = columns[index]?.name.trim() ?? '';
    return name === '' ? messages.columnLabel(index + 1) : name;
  }

  const isInvalid = (field: SizeGuideField) => invalid.includes(field);
  const errorOf = (field: SizeGuideField) => (isInvalid(field) ? { 'aria-describedby': `${id}-${field}-error` } : {});

  return (
    <form className="admin-form" onSubmit={(event) => void submit(event)}>
      {dialog}
      <p className="field-hint">{messages.hint}</p>
      <fieldset className="admin-section size-guide-fieldset" {...errorOf('columns')}>
        <legend>{messages.columnsTitle}</legend>
        {columns.map((column, index) => (
          <div className="inline-form" key={column.key}>
            <Field className="flex-[1_1_200px]">
              <FieldLabel>{messages.columnLabel(index + 1)}</FieldLabel>
              <FieldInput
                name={`column-${String(column.key)}`}
                autoComplete="off"
                value={column.name}
                maxLength={30}
                aria-invalid={isInvalid('columns')}
                onChange={(event) => {
                  setColumn(column.key, event.target.value);
                }}
              />
            </Field>
            <Button
              aria-label={messages.removeColumn(columnName(index))}
              disabled={busy || columns.length === 1}
              onClick={() => {
                // Its values go too, so a column added later under the same key starts empty.
                setDraft({
                  ...draft,
                  columns: columns.filter((other) => other.key !== column.key),
                  rows: rows.map((row) => ({
                    ...row,
                    values: Object.fromEntries(
                      Object.entries(row.values).filter(([key]) => Number(key) !== column.key),
                    ),
                  })),
                });
              }}
            >
              {messages.remove}
            </Button>
          </div>
        ))}
        {isInvalid('columns') && (
          <p id={`${id}-columns-error`} className="field-error">
            {messages.invalidColumns}
          </p>
        )}
        <div className="admin-actions">
          <Button
            disabled={busy || columns.length >= MAX_COLUMNS}
            onClick={() => {
              setDraft({ ...draft, columns: [...columns, { key: newKey(columns), name: '' }] });
            }}
          >
            {messages.addColumn}
          </Button>
        </div>
      </fieldset>
      <fieldset className="admin-section size-guide-fieldset" {...errorOf('rows')}>
        <legend>{messages.rowsTitle}</legend>
        <ol className="admin-list">
          {rows.map((row, index) => (
            <li className="admin-card" key={row.key}>
              <fieldset className="size-guide-fieldset">
                <legend>{messages.rowTitle(index + 1)}</legend>
                <Field>
                  <FieldLabel>{messages.sizeLabel}</FieldLabel>
                  <FieldInput
                    name={`size-${String(row.key)}`}
                    autoComplete="off"
                    value={row.size}
                    maxLength={20}
                    aria-invalid={isInvalid('rows')}
                    onChange={(event) => {
                      setRow(row.key, { size: event.target.value });
                    }}
                  />
                </Field>
                {columns.map((column, columnIndex) => (
                  <Field key={column.key}>
                    <FieldLabel>{columnName(columnIndex)}</FieldLabel>
                    <FieldInput
                      name={`value-${String(row.key)}-${String(column.key)}`}
                      autoComplete="off"
                      value={row.values[column.key] ?? ''}
                      maxLength={20}
                      aria-invalid={isInvalid('rows')}
                      onChange={(event) => {
                        setRow(row.key, { values: { ...row.values, [column.key]: event.target.value } });
                      }}
                    />
                  </Field>
                ))}
              </fieldset>
              <div className="admin-actions">
                <Button size="icon"
                  aria-label={messages.moveUp(index + 1)}
                  disabled={busy || index === 0}
                  onClick={() => {
                    moveRow(index, -1);
                  }}
                >
                  ↑
                </Button>
                <Button size="icon"
                  aria-label={messages.moveDown(index + 1)}
                  disabled={busy || index === rows.length - 1}
                  onClick={() => {
                    moveRow(index, 1);
                  }}
                >
                  ↓
                </Button>
                <Button
                  aria-label={messages.removeRow(index + 1)}
                  disabled={busy || rows.length === 1}
                  onClick={() => {
                    setDraft({ ...draft, rows: rows.filter((other) => other.key !== row.key) });
                  }}
                >
                  {messages.remove}
                </Button>
              </div>
            </li>
          ))}
        </ol>
        {isInvalid('rows') && (
          <p id={`${id}-rows-error`} className="field-error">
            {messages.invalidRows}
          </p>
        )}
        <div className="admin-actions">
          <Button
            disabled={busy || rows.length >= MAX_ROWS}
            onClick={() => {
              setDraft({ ...draft, rows: [...rows, { key: newKey(rows), size: '', values: {} }] });
            }}
          >
            {messages.addRow}
          </Button>
        </div>
      </fieldset>
      <Field hint={messages.noteHint} error={isInvalid('note') ? messages.invalidNote : undefined}>
        <FieldLabel>{messages.note}</FieldLabel>
        <FieldTextarea
          name="note"
          value={note}
          rows={3}
          maxLength={500}
          onChange={(event) => {
            setDraft({ ...draft, note: event.target.value });
          }}
        />
      </Field>
      <Feedback notice={notice} />
      <div className="admin-actions">
        <Button variant="primary" type="submit" disabled={busy}>
          {esAdmin.save}
        </Button>
        {guide !== null && (
          <Button variant="danger" disabled={busy} onClick={() => void remove()}>
            {messages.delete}
          </Button>
        )}
      </div>
    </form>
  );
}

/** RNF-31.5 at /admin/categorias/:categoryId/guia-de-talles: the size guide of one category. */
export function SizeGuidePage() {
  const { categoryId = '' } = useParams();
  const queryClient = useQueryClient();
  const found = useQuery({
    queryKey: sizeGuideKey(categoryId),
    queryFn: ({ signal }) => fetchSizeGuide(categoryId, signal),
  });
  const loaded = found.data?.status === 'found' ? found.data.category : null;

  return (
    <>
      <title>{`${messages.title} · ${esAdmin.title}`}</title>
      <Link to="/admin/categorias" className="back-link">
        {messages.back}
      </Link>
      {found.isPending && <p role="status">{esAdmin.loading}</p>}
      {found.isError && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <Button onClick={() => void found.refetch()}>
            {esAdmin.retry}
          </Button>
        </div>
      )}
      {found.data?.status === 'notFound' && (
        <>
          <h1>{messages.title}</h1>
          <p role="alert">{messages.notFound}</p>
        </>
      )}
      {loaded !== null && (
        <>
          <h1>{messages.heading(loaded.categoryName)}</h1>
          {loaded.guide === null && <p>{messages.noGuide}</p>}
          <SizeGuideForm
            categoryId={categoryId}
            guide={loaded.guide}
            onChanged={(guide) => {
              const next: CategoryGuideAnswer = {
                status: 'found',
                category: { categoryName: loaded.categoryName, guide },
              };
              queryClient.setQueryData(sizeGuideKey(categoryId), next);
            }}
          />
        </>
      )}
    </>
  );
}
