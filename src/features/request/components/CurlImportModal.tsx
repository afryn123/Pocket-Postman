import { useState } from '@lynx-js/react';

import { Banner } from '../../../components/Banner.js';
import { Button } from '../../../components/Button.js';
import { Modal } from '../../../components/Modal.js';
import { TextField } from '../../../components/TextField.js';
import { redactUrl } from '../../history/history.sanitize.js';
import { parseCurl } from '../request.curl.js';
import type { RequestDraft } from '../request.types.js';

export function CurlImportModal({
  onImport,
  onClose,
}: {
  onImport: (draft: RequestDraft) => void;
  onClose: () => void;
}) {
  const [input, setInput] = useState('');
  const [parsed, setParsed] = useState<RequestDraft | null>(null);
  const [error, setError] = useState('');
  const preview = () => {
    'background only';
    try {
      setParsed(parseCurl(input));
      setError('');
    } catch (error) {
      setParsed(null);
      setError(
        error instanceof Error
          ? error.message
          : 'Unable to import this cURL command.',
      );
    }
  };
  return (
    <Modal title="Import cURL" onClose={onClose}>
      <text className="muted">
        Paste cURL in Bash format, as copied from Postman or browser developer
        tools. The request opens as a new draft.
      </text>
      <view className="spacer-m" />
      <TextField
        label="cURL command"
        value={input}
        multiline
        monospace
        hasError={Boolean(error)}
        placeholder="curl 'https://example.com/api/users'"
        onChange={(value) => {
          'background only';
          setInput(value);
          setParsed(null);
          setError('');
        }}
      />
      <Banner tone="error" messages={error ? [error] : []} />
      {parsed ? (
        <view className="card" style={{ marginTop: '12px' }}>
          <text className="banner-text">
            {parsed.method} {redactUrl(parsed.url, [])}
          </text>
          <text className="muted">
            {parsed.headers.length} headers · {parsed.auth.type} auth ·{' '}
            {parsed.bodyType} body
          </text>
          <text className="muted">
            Tap Open request to replace the editor. Nothing is sent or saved
            until you choose Send or Save.
          </text>
        </view>
      ) : null}
      <view className="modal-actions">
        <Button label="Cancel" variant="ghost" onTap={onClose} />
        <view className="spacer-s" />
        {parsed ? (
          <Button
            label="Open request"
            variant="primary"
            onTap={() => onImport(parsed)}
          />
        ) : (
          <Button
            label="Preview request"
            variant="primary"
            disabled={!input.trim()}
            onTap={preview}
          />
        )}
      </view>
    </Modal>
  );
}
