export interface TabOption<T extends string> {
  value: T;
  label: string;
}

export function Tabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <view className="tabs">
      {options.map((option) => (
        <view
          key={option.value}
          className={`tab${option.value === value ? ' tab-active' : ''}`}
          bindtap={() => onChange(option.value)}
        >
          <text className="tab-label">{option.label}</text>
        </view>
      ))}
    </view>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <view className="chips">
      {options.map((option) => (
        <view
          key={option.value}
          className={`chip${option.value === value ? ' chip-active' : ''}`}
          bindtap={() => onChange(option.value)}
        >
          <text className="chip-label">{option.label}</text>
        </view>
      ))}
    </view>
  );
}
