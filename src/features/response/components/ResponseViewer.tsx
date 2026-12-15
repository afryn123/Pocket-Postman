import { useMemo, useState } from '@lynx-js/react';

import { Banner } from '../../../components/Banner.js';
import { Button } from '../../../components/Button.js';
import { Tabs } from '../../../components/Tabs.js';
import { copyToClipboard } from '../../../lib/clipboard.js';
import { formatBytes, formatDuration } from '../../../utils/format.js';
import {
  formatBody,
  statusTone,
  truncateForDisplay,
} from '../response.format.js';
import type { HttpResponse } from '../response.types.js';
import { JsonTree } from './JsonTree.js';

type ViewMode = 'pretty' | 'raw' | 'headers';

function TruncatedText({ text }: { text: string }) {
  const display = truncateForDisplay(text);
  return (
    <view className="column">
      {display.truncated ? (
        <Banner
          tone="warning"
          messages={[
            `Showing the first ${formatBytes(display.text.length)} of ${formatBytes(display.totalChars)} characters. Copy the response to get the full body.`,
          ]}
        />
      ) : null}
      <view className="code-block">
        <text className="code-text">{display.text}</text>
      </view>
    </view>
  );
}

export function ResponseViewer({
  response,
  onCopied,
  onError,
}: {
  response: HttpResponse;
  onCopied: () => void;
  onError: (error: unknown) => void;
}) {
  const [mode, setMode] = useState<ViewMode>('pretty');
  const formatted = useMemo(
    () => formatBody(response.body, response.headers),
    [response],
  );
  const tone = statusTone(response.status);

  const copy = () => {
    const text =
      mode === 'headers'
        ? response.headers.map(([k, v]) => `${k}: ${v}`).join('\n')
        : formatted.kind === 'json' && mode === 'pretty'
          ? formatted.pretty
          : response.body;
    copyToClipboard(text).then(onCopied).catch(onError);
  };

  return (
    <view className="column">
      <view className="status-bar">
        <text className={`status-code status-${tone}`}>
          {`${response.status} ${response.statusText}`.trim()}
        </text>
        <text className="metric">{formatDuration(response.durationMs)}</text>
        <text className="metric">{formatBytes(response.sizeBytes)}</text>
        <view className="grow" />
        <Button label="Copy" small onTap={copy} />
      </view>
      <Tabs
        options={[
          { value: 'pretty', label: 'Pretty' },
          { value: 'raw', label: 'Raw' },
          { value: 'headers', label: `Headers (${response.headers.length})` },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === 'pretty' ? (
        formatted.kind === 'empty' ? (
          <text className="muted" style={{ marginTop: '12px' }}>
            Response has no body.
          </text>
        ) : formatted.kind === 'json' ? (
          <view className="code-block">
            <JsonTree value={formatted.value} />
          </view>
        ) : (
          <view className="column">
            {formatted.note ? (
              <Banner tone="info" messages={[formatted.note]} />
            ) : null}
            <TruncatedText text={formatted.text} />
          </view>
        )
      ) : null}
      {mode === 'raw' ? (
        response.body.length === 0 ? (
          <text className="muted" style={{ marginTop: '12px' }}>
            Response has no body.
          </text>
        ) : (
          <TruncatedText text={response.body} />
        )
      ) : null}
      {mode === 'headers' ? (
        <view className="code-block">
          {response.headers.length === 0 ? (
            <text className="muted">No headers reported.</text>
          ) : (
            response.headers.map(([key, value], index) => (
              <view key={`${key}-${index}`} className="header-line">
                <text className="code-text json-key">{key}</text>
                <text className="code-text">{value}</text>
              </view>
            ))
          )}
        </view>
      ) : null}
    </view>
  );
}
