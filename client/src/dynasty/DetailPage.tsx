import type { ReactNode } from 'react';

export function DetailPage({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <article className="dyn-page gm-detail">
      <button className="linkish" onClick={onClose}>
        ← Back
      </button>
      <h1 className="gm-title">{title}</h1>
      {children}
    </article>
  );
}
