import { useState } from '@lynx-js/react';

import { Button } from '../../../components/Button.js';
import { MethodBadge } from '../../../components/MethodBadge.js';
import { Modal } from '../../../components/Modal.js';
import { TextField } from '../../../components/TextField.js';
import {
  isStandardMethod,
  STANDARD_METHODS,
  validateMethodName,
} from '../http-methods.js';

export function MethodPicker({
  current,
  onSelect,
  onClose,
}: {
  current: string;
  onSelect: (method: string) => void;
  onClose: () => void;
}) {
  const [custom, setCustom] = useState(
    isStandardMethod(current) ? '' : current,
  );
  const [error, setError] = useState<string | null>(null);

  const applyCustom = () => {
    const method = custom.trim();
    const validation = validateMethodName(method);
    if (validation) {
      setError(validation);
      return;
    }
    onSelect(method);
  };

  return (
    <Modal title="HTTP method" onClose={onClose}>
      <view className="chips">
        {STANDARD_METHODS.map((method) => (
          <view
            key={method}
            className={`chip${method === current ? ' chip-active' : ''}`}
            bindtap={() => onSelect(method)}
          >
            <MethodBadge method={method} />
          </view>
        ))}
      </view>
      <text className="section-label">CUSTOM METHOD</text>
      <view className="row">
        <view className="grow">
          <TextField
            value={custom}
            placeholder="e.g. PROPFIND"
            monospace
            hasError={error !== null}
            onChange={(value) => {
              setCustom(value);
              setError(null);
            }}
            onConfirm={applyCustom}
          />
        </view>
        <view className="spacer-s" />
        <Button label="Use" variant="primary" onTap={applyCustom} />
      </view>
      {error ? <text className="banner-text status-error">{error}</text> : null}
      <text className="muted">
        Methods are sent exactly as typed (case-sensitive).
      </text>
    </Modal>
  );
}
