export function Checkbox({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <view
      className={`checkbox${checked ? ' checkbox-on' : ''}`}
      bindtap={() => onChange(!checked)}
    >
      {checked ? <text className="checkbox-mark">✓</text> : null}
    </view>
  );
}
