import React from 'react';

interface FloatingInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  trailing?: React.ReactNode;
}

export function FloatingInput({ label, trailing, id, style, ...rest }: FloatingInputProps) {
  const inputId = id || `fld-${label.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
  return (
    <div className="op-floating-wrap">
      <input
        id={inputId}
        className="op-floating-input"
        placeholder=" "
        style={style}
        {...rest}
      />
      <label className="op-floating-label" htmlFor={inputId}>
        {label}
      </label>
      {trailing && (
        <div
          style={{
            position: 'absolute',
            right: 12,
            top: '50%',
            transform: 'translateY(-50%)',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          {trailing}
        </div>
      )}
    </div>
  );
}
