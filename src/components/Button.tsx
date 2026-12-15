export interface ButtonProps {
  label: string;
  onTap: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  small?: boolean;
  disabled?: boolean;
}

export function Button({
  label,
  onTap,
  variant = 'secondary',
  small = false,
  disabled = false,
}: ButtonProps) {
  const classes = [
    'btn',
    variant !== 'secondary' ? `btn-${variant}` : '',
    small ? 'btn-small' : '',
    disabled ? 'btn-disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <view
      className={classes}
      bindtap={() => {
        if (!disabled) onTap();
      }}
    >
      <text className="btn-label">{label}</text>
    </view>
  );
}

export function IconButton({
  icon,
  onTap,
}: {
  icon: string;
  onTap: () => void;
}) {
  return (
    <view className="icon-button" catchtap={onTap}>
      <text className="icon-label">{icon}</text>
    </view>
  );
}
