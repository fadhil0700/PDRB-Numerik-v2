import { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart, ScatterChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TooltipComponent,
} from 'echarts/components';
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers';
import type { EChartsCoreOption } from 'echarts/core';
import { Table2, BarChart2, Download } from 'lucide-react';

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TooltipComponent,
  CanvasRenderer,
  SVGRenderer,
]);

export interface AccessibleChartProps {
  title: string;
  subtitle?: string;
  option: EChartsCoreOption;
  height?: number;
  tableHeaders?: string[];
  tableRows?: Array<Array<string | number>>;
  onPointClick?: (name: string) => void;
  exportFileName?: string;
}

export function AccessibleChart({
  title,
  subtitle,
  option,
  height = 320,
  tableHeaders,
  tableRows,
  onPointClick,
  exportFileName,
}: AccessibleChartProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const instRef = useRef<echarts.ECharts | null>(null);
  const [showTable, setShowTable] = useState(false);

  useEffect(() => {
    if (showTable || !ref.current) return;
    const chart = echarts.init(ref.current, undefined, { renderer: 'canvas' });
    instRef.current = chart;
    chart.setOption(option, { notMerge: true });

    if (onPointClick) {
      chart.on('click', (params: { name?: string }) => {
        if (params.name) onPointClick(params.name);
      });
    }

    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      chart.dispose();
      instRef.current = null;
    };
  }, [showTable, option, onPointClick]);

  const handleExportPng = () => {
    if (!instRef.current) return;
    const url = instRef.current.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#ffffff' });
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportFileName ?? 'grafik-pdrb'}.png`;
    a.click();
  };

  return (
    <div className="card p-4 sm:p-5 space-y-3 print-avoid-break">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[var(--ink)]">{title}</h3>
          {subtitle && <p className="text-xs text-[var(--ink-3)] mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1.5 no-print">
          {tableHeaders && tableRows && (
            <button
              type="button"
              onClick={() => setShowTable((v) => !v)}
              className="btn-secondary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
            >
              {showTable ? <BarChart2 className="w-3.5 h-3.5" /> : <Table2 className="w-3.5 h-3.5" />}
              {showTable ? 'Lihat grafik' : 'Lihat sebagai tabel'}
            </button>
          )}
          {!showTable && (
            <button
              type="button"
              onClick={handleExportPng}
              title="Unduh grafik sebagai PNG"
              className="btn-secondary p-1.5 text-[11px]"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {showTable && tableHeaders && tableRows ? (
        <div className="overflow-x-auto max-h-80 border border-[var(--border)] rounded-xl">
          <table className="w-full text-xs text-left border-collapse font-num">
            <thead>
              <tr className="bg-[var(--surface-2)] text-[var(--ink-2)]">
                {tableHeaders.map((h) => (
                  <th key={h} className="py-2 px-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {tableRows.map((row, idx) => (
                <tr key={idx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="py-1.5 px-3">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={ref} style={{ width: '100%', height: `${height}px` }} />
      )}
    </div>
  );
}
