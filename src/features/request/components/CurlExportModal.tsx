import { useState } from '@lynx-js/react';

import { Banner } from '../../../components/Banner.js';
import { Button } from '../../../components/Button.js';
import { Modal } from '../../../components/Modal.js';
import { copyToClipboard } from '../../../lib/clipboard.js';

export function CurlExportModal({
  command,
  warnings,
  onClose,
  onCopied,
  onError,
}: {
  command: string;
  warnings: string[];
  onClose: () => void;
  onCopied: () => void;
  onError: (error: unknown) => void;
}) {
  const [copying, setCopying] = useState(false);
  const copy = async () => {
    'background only';
    setCopying(true);
    try {
      await copyToClipboard(command);
      onCopied();
    } catch (error) {
      onError(error);
    } finally {
      setCopying(false);
    }
  };
  return (
    <Modal title="Copy as cURL" onClose={onClose}>
      <text className="muted">
        Ready for Bash, Git Bash or WSL. Includes values from the active
        environment and authentication, so share it carefully.
      </text>
      <Banner tone="warning" messages={warnings} />
      <view className="code-block">
        <text className="code-text">
          {command.length > 20_000
            ? `${command.slice(0, 20_000)}\n… Preview shortened. Copy includes the full command.`
            : command}
        </text>
      </view>
      <view className="modal-actions">
        <Button label="Close" variant="ghost" onTap={onClose} />
        <view className="spacer-s" />
        <Button
          label={copying ? 'Copying…' : 'Copy cURL'}
          variant="primary"
          disabled={copying}
          onTap={copy}
        />
      </view>
    </Modal>
  );
}
