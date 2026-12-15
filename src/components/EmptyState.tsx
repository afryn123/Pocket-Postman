import { Button } from './Button.js';

export interface EmptyStateProps {
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  message,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <view className="empty">
      <text className="empty-title">{title}</text>
      {message ? <text className="empty-message">{message}</text> : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} variant="primary" small onTap={onAction} />
      ) : null}
    </view>
  );
}
