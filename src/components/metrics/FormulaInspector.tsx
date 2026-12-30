import { useMemo, useState } from 'react';
import katex from 'katex';
import { Calculator, X } from 'lucide-react';
import type { FormulaTrace } from '../../core/types/domain';

export function KatexFormula({
  latex,
  displayMode = true,
}: {
  latex: string;
  displayMode?: boolean;
}) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        displayMode,
        trust: false,
        strict: 'ignore',
        throwOnError: false,
      });
    } catch {
      return latex;
    }
  }, [latex, displayMode]);

  return (
    <div
      className={displayMode ? 'overflow-x-auto py-2 px-3 rounded-lg bg-[var(--surface-2)]' : 'inline'}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function FormulaInspectorButton({ trace }: { trace: FormulaTrace }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--adhb)] hover:underline no-print"
      >
        <Calculator className="w-3 h-3" /> Lihat cara hitung
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={trace.title}
        >
          <div className="card max-w-lg w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--adhb)]">
                  Formula Inspector
                </div>
                <h3 className="text-base font-bold text-[var(--ink)]">{trace.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup"
                className="btn-secondary p-1.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--ink-2)]">Rumus Baku BPS</div>
              <KatexFormula latex={trace.latexFormula} />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--ink-2)]">Substitusi Angka Aktual</div>
              <KatexFormula latex={trace.latexSubstitution} />
            </div>

            <div className="rounded-xl p-3 bg-[var(--surface-2)] text-xs text-[var(--ink-2)] space-y-1">
              <div>
                <strong>Hasil:</strong> <span className="font-num font-bold text-[var(--ink)]">{trace.resultFormatted}</span>
              </div>
              <p className="leading-relaxed">{trace.interpretation}</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
