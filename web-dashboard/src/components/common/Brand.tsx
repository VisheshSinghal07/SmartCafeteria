import React from 'react';

export const Brand: React.FC = () => (
  <div className="flex items-center gap-2.5">
    <span className="w-8 h-8 rounded-lg bg-ink text-canvas flex items-center justify-center font-serif text-lg leading-none">
      S
    </span>
    <div className="leading-tight">
      <p className="text-sm font-semibold text-ink">Smart Cafeteria</p>
      <p className="text-xs text-ink-3">Operations</p>
    </div>
  </div>
);
