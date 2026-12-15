import { useState } from '@lynx-js/react';

import type { JsonValue } from '../../../utils/json.js';
import {
  collapsedPreview,
  jsonTokenType,
  TREE_PAGE_SIZE,
} from '../response.format.js';

const INDENT_PX = 14;
/** Nodes deeper than this start collapsed to keep rendering cheap. */
const AUTO_EXPAND_DEPTH = 1;

interface NodeProps {
  name: string | null;
  value: JsonValue;
  depth: number;
  isLast: boolean;
}

function Primitive({ value }: { value: JsonValue }) {
  return (
    <text className={`code-text json-${jsonTokenType(value)}`}>
      {JSON.stringify(value)}
    </text>
  );
}

function KeyLabel({ name }: { name: string | null }) {
  if (name === null) return null;
  return (
    <text className="code-text json-key">{`${JSON.stringify(name)}: `}</text>
  );
}

function JsonNode({ name, value, depth, isLast }: NodeProps) {
  const [expanded, setExpanded] = useState(depth <= AUTO_EXPAND_DEPTH);
  const [visible, setVisible] = useState(TREE_PAGE_SIZE);
  const comma = isLast ? '' : ',';
  const indent = { paddingLeft: `${depth * INDENT_PX}px` };

  if (value === null || typeof value !== 'object') {
    return (
      <view className="json-line" style={indent}>
        <text className="json-toggle code-text"> </text>
        <KeyLabel name={name} />
        <Primitive value={value} />
        <text className="code-text">{comma}</text>
      </view>
    );
  }

  const isArray = Array.isArray(value);
  const entries: [string | null, JsonValue][] = isArray
    ? value.map((item) => [null, item])
    : Object.entries(value);
  const [open, close] = isArray ? ['[', ']'] : ['{', '}'];

  if (entries.length === 0) {
    return (
      <view className="json-line" style={indent}>
        <text className="json-toggle code-text"> </text>
        <KeyLabel name={name} />
        <text className="code-text">{`${open}${close}${comma}`}</text>
      </view>
    );
  }

  return (
    <view className="column">
      <view
        className="json-line"
        style={indent}
        bindtap={() => setExpanded(!expanded)}
      >
        <text className="json-toggle code-text">{expanded ? '▾' : '▸'}</text>
        <KeyLabel name={name} />
        <text className="code-text">
          {expanded ? open : `${collapsedPreview(value)}${comma}`}
        </text>
      </view>
      {expanded ? (
        <view className="column">
          {entries.slice(0, visible).map(([key, child], index) => (
            <JsonNode
              key={key ?? String(index)}
              name={key}
              value={child}
              depth={depth + 1}
              isLast={index === entries.length - 1}
            />
          ))}
          {entries.length > visible ? (
            <view
              className="json-line"
              style={{ paddingLeft: `${(depth + 1) * INDENT_PX}px` }}
              bindtap={() => setVisible(visible + TREE_PAGE_SIZE)}
            >
              <text className="code-text json-null">
                {`… show ${Math.min(TREE_PAGE_SIZE, entries.length - visible)} more of ${entries.length - visible}`}
              </text>
            </view>
          ) : null}
          <view className="json-line" style={indent}>
            <text className="json-toggle code-text"> </text>
            <text className="code-text">{`${close}${comma}`}</text>
          </view>
        </view>
      ) : null}
    </view>
  );
}

export function JsonTree({ value }: { value: JsonValue }) {
  return <JsonNode name={null} value={value} depth={0} isLast />;
}
