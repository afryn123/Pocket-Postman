import type { ReactNode } from '@lynx-js/react';

import { Button } from './Button.js';

export interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** Bottom sheet rendered above the current screen. */
export function Modal({ title, onClose, children }: ModalProps) {
  return (
    <view className="modal-backdrop" bindtap={onClose}>
      {/* catchtap stops taps inside the sheet from closing it. */}
      <view className="modal" catchtap={() => {}}>
        <text className="modal-title">{title}</text>
        <scroll-view
          scroll-orientation="vertical"
          style={{ maxHeight: '520px' }}
        >
          <view className="column">{children}</view>
        </scroll-view>
      </view>
    </view>
  );
}

export interface ConfirmModalProps {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  title,
  message,
  confirmLabel,
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <Modal title={title} onClose={onCancel}>
      <text className="banner-text">{message}</text>
      <view className="modal-actions">
        <Button label="Cancel" variant="ghost" onTap={onCancel} />
        <view className="spacer-s" />
        <Button
          label={confirmLabel}
          variant={danger ? 'danger' : 'primary'}
          onTap={onConfirm}
        />
      </view>
    </Modal>
  );
}
