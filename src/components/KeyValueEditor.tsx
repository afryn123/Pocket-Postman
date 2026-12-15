import { newKeyValue } from '../features/request/request.draft.js';
import type { KeyValue } from '../features/request/request.types.js';
import { Button, IconButton } from './Button.js';
import { Checkbox } from './Checkbox.js';
import { TextField } from './TextField.js';

export interface KeyValueEditorProps {
  rows: KeyValue[];
  onChange: (rows: KeyValue[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  addLabel?: string;
}

/** Editable list of key/value pairs with per-row enable toggles. */
export function KeyValueEditor({
  rows,
  onChange,
  keyPlaceholder = 'Key',
  valuePlaceholder = 'Value',
  addLabel = 'Add row',
}: KeyValueEditorProps) {
  const update = (id: string, patch: Partial<KeyValue>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  return (
    <view className="column">
      {rows.map((row) => (
        <view key={row.id} className="kv-row">
          <Checkbox
            checked={row.enabled}
            onChange={(enabled) => update(row.id, { enabled })}
          />
          <view className="kv-cell">
            <TextField
              value={row.key}
              placeholder={keyPlaceholder}
              monospace
              onChange={(key) => update(row.id, { key })}
            />
          </view>
          <view className="kv-cell">
            <TextField
              value={row.value}
              placeholder={valuePlaceholder}
              monospace
              onChange={(value) => update(row.id, { value })}
            />
          </view>
          <IconButton
            icon="✕"
            onTap={() => onChange(rows.filter((r) => r.id !== row.id))}
          />
        </view>
      ))}
      <view className="row">
        <Button
          label={`+ ${addLabel}`}
          small
          onTap={() => onChange([...rows, newKeyValue()])}
        />
      </view>
    </view>
  );
}
