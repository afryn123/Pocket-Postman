import { Chips } from '../../../components/Tabs.js';
import { TextField } from '../../../components/TextField.js';
import {
  AUTH_TYPE_LABELS,
  type AuthConfig,
  type AuthType,
} from '../request.types.js';

const AUTH_OPTIONS = (Object.keys(AUTH_TYPE_LABELS) as AuthType[]).map(
  (value) => ({
    value,
    label: AUTH_TYPE_LABELS[value],
  }),
);

export function AuthEditor({
  auth,
  onChange,
}: {
  auth: AuthConfig;
  onChange: (auth: AuthConfig) => void;
}) {
  const set = (patch: Partial<AuthConfig>) => onChange({ ...auth, ...patch });

  return (
    <view className="column">
      <view className="spacer-m" />
      <Chips
        options={AUTH_OPTIONS}
        value={auth.type}
        onChange={(type) => set({ type })}
      />
      {auth.type === 'none' ? (
        <text className="muted">This request does not use authorization.</text>
      ) : null}
      {auth.type === 'bearer' ? (
        <TextField
          label="Token"
          value={auth.bearerToken}
          placeholder="{{access_token}}"
          monospace
          secure
          onChange={(bearerToken) => set({ bearerToken })}
        />
      ) : null}
      {auth.type === 'basic' ? (
        <view className="column">
          <TextField
            label="Username"
            value={auth.basicUsername}
            onChange={(basicUsername) => set({ basicUsername })}
          />
          <view className="spacer-s" />
          <TextField
            label="Password"
            value={auth.basicPassword}
            secure
            onChange={(basicPassword) => set({ basicPassword })}
          />
        </view>
      ) : null}
      {auth.type === 'apikey' ? (
        <view className="column">
          <TextField
            label="Key"
            value={auth.apiKeyName}
            monospace
            onChange={(apiKeyName) => set({ apiKeyName })}
          />
          <view className="spacer-s" />
          <TextField
            label="Value"
            value={auth.apiKeyValue}
            monospace
            secure
            onChange={(apiKeyValue) => set({ apiKeyValue })}
          />
          <text className="section-label">ADD TO</text>
          <Chips
            options={[
              { value: 'header', label: 'Header' },
              { value: 'query', label: 'Query params' },
            ]}
            value={auth.apiKeyLocation}
            onChange={(apiKeyLocation) => set({ apiKeyLocation })}
          />
        </view>
      ) : null}
      {auth.type !== 'none' ? (
        <text className="muted">
          Secrets are kept in the device keychain/keystore, never in the
          database or history.
        </text>
      ) : null}
    </view>
  );
}
