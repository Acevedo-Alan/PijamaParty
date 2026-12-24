import { useState, type DragEvent } from 'react';

interface DropZoneProps {
  label: string;
  /** Shown to those with a mouse, who can drop files. */
  hint: string;
  accept: string;
  multiple?: boolean;
  describedBy?: string;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}

function hasFiles(event: DragEvent): boolean {
  return event.dataTransfer.types.includes('Files');
}

/** A file field that also takes files dropped on it (UC-06, UC-48). Dropped files are not filtered by `accept`. */
export function DropZone({ label, hint, accept, multiple = false, describedBy, disabled = false, onFiles }: DropZoneProps) {
  const [over, setOver] = useState(false);
  // Picking the same files again needs a fresh input.
  const [version, setVersion] = useState(0);

  function take(files: File[]) {
    if (files.length > 0) {
      setVersion((value) => value + 1);
      onFiles(files);
    }
  }

  return (
    <div
      className={over ? 'drop-zone over' : 'drop-zone'}
      onDragOver={(event) => {
        if (hasFiles(event)) {
          // Without this the browser opens the file and leaves the page, even while disabled.
          event.preventDefault();
          setOver(!disabled);
        }
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
          setOver(false);
        }
      }}
      onDrop={(event) => {
        if (hasFiles(event)) {
          event.preventDefault();
          setOver(false);
          if (!disabled) {
            take([...event.dataTransfer.files]);
          }
        }
      }}
    >
      <label className="field">
        <span>{label}</span>
        <input
          key={version}
          type="file"
          multiple={multiple}
          accept={accept}
          disabled={disabled}
          aria-describedby={describedBy}
          onChange={(event) => {
            take([...(event.target.files ?? [])]);
          }}
        />
      </label>
      <p className="field-hint drop-hint">{hint}</p>
    </div>
  );
}
