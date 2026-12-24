import type { ReactNode } from 'react';
import './OrnateCard.css';

/** The store's filigree under a centered or left title (T-E7-99); decorative. */
export function Filigree({ className }: { className?: string }) {
  return <span className={className === undefined ? 'filigree' : `filigree ${className}`} aria-hidden="true" />;
}

/**
 * T-E7-103, T-E7-119: the store's ornate sheet: white, with a soft bordó edge, a line of stitches inside it and a
 * scroll at each corner. The questions of the FAQ and the product page's purchase card sit on it.
 */
export function OrnateCard({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={className === undefined ? 'ornate-card' : `ornate-card ${className}`}>
      <span className="ornate-corner tl" aria-hidden="true" />
      <span className="ornate-corner tr" aria-hidden="true" />
      <span className="ornate-corner bl" aria-hidden="true" />
      <span className="ornate-corner br" aria-hidden="true" />
      {children}
    </div>
  );
}
