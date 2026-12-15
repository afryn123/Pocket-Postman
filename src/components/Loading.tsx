export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <view className="loading">
      <view className="spinner" />
      <text className="muted">{label}</text>
    </view>
  );
}
