'use client';

import { useEffect, useState } from 'react';

export function GridOverlay() {
  const [visible, setVisible] = useState(false);
  const [cols, setCols] = useState(12);

  useEffect(() => {
    const update = () => {
      const v = parseInt(
        getComputedStyle(document.documentElement).getPropertyValue('--grid-columns'),
        10,
      );
      setCols(v || 12);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'g' || e.key === 'G') {
        setVisible((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      {/* Toggle button — always visible in dev */}
      <button
        onClick={() => setVisible((v) => !v)}
        style={{
          position: 'fixed',
          bottom: 12,
          right: 12,
          zIndex: 100000,
          padding: '4px 10px',
          fontSize: 11,
          fontFamily: 'monospace',
          background: visible ? 'rgba(255,0,128,0.85)' : 'rgba(0,0,0,0.6)',
          color: '#fff',
          border: '1px solid rgba(255,0,128,0.6)',
          cursor: 'pointer',
          borderRadius: 4,
        }}
        title="Toggle grid overlay (G)"
      >
        grid {visible ? 'on' : 'off'} · {cols} cols
      </button>

      {visible && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 99999,
            display: 'grid',
            gridTemplateColumns: `repeat(${cols}, 1fr)`,
            gap: 'var(--grid-gutter)',
            paddingInline: 'var(--grid-margin)',
          }}
        >
          {Array.from({ length: cols }, (_, i) => (
            <div
              key={i}
              style={{
                background: 'rgba(255,0,128,0.12)',
                borderLeft: '1px solid rgba(255,0,128,0.5)',
                borderRight: '1px solid rgba(255,0,128,0.5)',
              }}
            />
          ))}
        </div>
      )}
    </>
  );
}
