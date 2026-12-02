import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';

interface ModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: number;
}

export function Modal({ open, title, subtitle, onClose, children, maxWidth = 560 }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="op-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div
        className="op-modal"
        style={{ width: `min(${maxWidth}px, 100%)` }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 18 }}>
          <div>
            <h3 className="font-display" style={{ margin: 0, fontSize: 19, fontWeight: 700, color: 'var(--text-1)' }}>
              {title}
            </h3>
            {subtitle && (
              <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-2)' }}>{subtitle}</p>
            )}
          </div>
          <Button variant="secondary" size="sm" onClick={onClose} aria-label="Close modal">
            <X size={15} />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
