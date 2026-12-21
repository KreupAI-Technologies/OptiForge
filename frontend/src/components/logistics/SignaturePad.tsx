'use client';

import React, { useRef } from 'react';

/** Finger / mouse signature pad. */
function SignaturePad({ onChange }: { onChange: (dirty: boolean) => void }, ref: React.Ref<HTMLCanvasElement>) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  React.useImperativeHandle(ref, () => canvas.current as HTMLCanvasElement);
  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * e.currentTarget.width, ((e.clientY - r.top) / r.height) * e.currentTarget.height];
  };
  return (
    <canvas
      ref={canvas}
      width={600}
      height={180}
      className="h-36 w-full touch-none rounded-lg border border-gray-300 bg-white"
      onPointerDown={(e) => {
        const ctx = e.currentTarget.getContext('2d')!;
        const [x, y] = pos(e);
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#111827';
        ctx.beginPath();
        ctx.moveTo(x, y);
        drawing.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drawing.current) return;
        const ctx = e.currentTarget.getContext('2d')!;
        const [x, y] = pos(e);
        ctx.lineTo(x, y);
        ctx.stroke();
        onChange(true);
      }}
      onPointerUp={() => {
        drawing.current = false;
      }}
    />
  );
}
export const SignatureCanvas = React.forwardRef(SignaturePad);
