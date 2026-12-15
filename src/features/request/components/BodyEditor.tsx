import { Banner } from '../../../components/Banner.js';
import { Button } from '../../../components/Button.js';
import { KeyValueEditor } from '../../../components/KeyValueEditor.js';
import { Chips } from '../../../components/Tabs.js';
import { TextField } from '../../../components/TextField.js';
import { tryFormatJson, validateJson } from '../../../utils/json.js';
import { methodAllowsBody } from '../http-methods.js';
import {
  BODY_TYPE_LABELS,
  type BodyType,
  type RequestDraft,
} from '../request.types.js';

const BODY_OPTIONS = (Object.keys(BODY_TYPE_LABELS) as BodyType[]).map(
  (value) => ({
    value,
    label: BODY_TYPE_LABELS[value],
  }),
);

/** JSON with `{{var}}` placeholders cannot be validated until resolved. */
const hasVariables = (text: string) => /\{\{[^{}]+\}\}/.test(text);

export function BodyEditor({
  draft,
  onChange,
}: {
  draft: RequestDraft;
  onChange: (patch: Partial<RequestDraft>) => void;
}) {
  const jsonError =
    draft.bodyType === 'json' && !hasVariables(draft.bodyText)
      ? validateJson(draft.bodyText)
      : null;

  return (
    <view className="column">
      <view className="spacer-m" />
      <Chips
        options={BODY_OPTIONS}
        value={draft.bodyType}
        onChange={(bodyType) => onChange({ bodyType })}
      />
      {draft.bodyType !== 'none' && !methodAllowsBody(draft.method) ? (
        <Banner
          tone="warning"
          messages={[`${draft.method} requests are sent without a body.`]}
        />
      ) : null}
      {draft.bodyType === 'json' || draft.bodyType === 'text' ? (
        <view className="column">
          <TextField
            value={draft.bodyText}
            multiline
            monospace
            hasError={jsonError !== null}
            placeholder={
              draft.bodyType === 'json'
                ? '{\n  "key": "value"\n}'
                : 'Request body'
            }
            onChange={(bodyText) => onChange({ bodyText })}
          />
          {jsonError ? <Banner tone="error" messages={[jsonError]} /> : null}
          {draft.bodyType === 'json' ? (
            <view className="row" style={{ marginTop: '8px' }}>
              <Button
                label="Format JSON"
                small
                onTap={() => {
                  const formatted = tryFormatJson(draft.bodyText);
                  if (formatted) onChange({ bodyText: formatted });
                }}
              />
            </view>
          ) : null}
        </view>
      ) : null}
      {draft.bodyType === 'form-urlencoded' ||
      draft.bodyType === 'multipart' ? (
        <view className="column">
          <KeyValueEditor
            rows={draft.bodyFields}
            addLabel="Add field"
            onChange={(bodyFields) => onChange({ bodyFields })}
          />
          {draft.bodyType === 'multipart' ? (
            <text className="muted">
              Text fields only: Lynx fetch does not support FormData or file
              uploads.
            </text>
          ) : null}
        </view>
      ) : null}
    </view>
  );
}
