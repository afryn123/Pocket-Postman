import { useEffect, useRef } from '@lynx-js/react';
import type { NodesRef } from '@lynx-js/types';

/** Lynx inputs default to 140 characters; URLs and bodies need far more. */
const MAX_INPUT_LENGTH = 1_000_000;

export interface TextFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  multiline?: boolean;
  monospace?: boolean;
  secure?: boolean;
  numeric?: boolean;
  hasError?: boolean;
  onConfirm?: () => void;
}

/**
 * Text input built on the Lynx XElement `<input>`/`<textarea>`. These elements
 * have no controlled `value` prop, so external value changes are pushed with
 * the `setValue` UI method.
 */
export function TextField({
  value,
  onChange,
  placeholder,
  label,
  multiline = false,
  monospace = false,
  secure = false,
  numeric = false,
  hasError = false,
  onConfirm,
}: TextFieldProps) {
  const ref = useRef<NodesRef>(null);
  const lastValue = useRef(value);

  useEffect(() => {
    if (value === lastValue.current) return;
    lastValue.current = value;
    ref.current?.invoke({ method: 'setValue', params: { value } }).exec();
  }, [value]);

  const handleInput = (event: { detail: { value: string } }) => {
    lastValue.current = event.detail.value;
    onChange(event.detail.value);
  };

  const inputClass = `${multiline ? 'field-textarea' : 'field-input'}${monospace ? ' mono' : ''}`;

  return (
    <view className="column">
      {label ? <text className="field-label">{label}</text> : null}
      <view className={`field${hasError ? ' field-error' : ''}`}>
        {multiline ? (
          <textarea
            ref={ref}
            className={inputClass}
            default-value={value}
            placeholder={placeholder}
            maxlength={MAX_INPUT_LENGTH}
            bindinput={handleInput}
          />
        ) : (
          <input
            ref={ref}
            className={inputClass}
            default-value={value}
            placeholder={placeholder}
            maxlength={MAX_INPUT_LENGTH}
            type={secure ? 'password' : numeric ? 'number' : 'text'}
            confirm-type="done"
            ios-auto-correct={false}
            ios-spell-check={false}
            bindinput={handleInput}
            bindconfirm={() => onConfirm?.()}
          />
        )}
      </view>
    </view>
  );
}
