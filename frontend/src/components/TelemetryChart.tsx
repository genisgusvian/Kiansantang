import React, { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts';
import { Download, Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';

interface TelemetryChartProps {
  title: string;
  subtitle?: string;
  option: echarts.EChartsCoreOption;
  height?: string;
  className?: string;
}

export const TelemetryChart: React.FC<TelemetryChartProps> = ({
  title,
  subtitle,
  option,
  height = '280px',
  className = '',
}) => {
  const { resolvedTheme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const [isFs, setIsFs] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;
    const chart = echarts.init(containerRef.current, resolvedTheme === 'dark' ? 'dark' : undefined);
    chartRef.current = chart;

    const handleResize = () => chart.resize();
    window.addEventListener('resize', handleResize);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => chart.resize());
      ro.observe(containerRef.current);
    }
    return () => {
      window.removeEventListener('resize', handleResize);
      ro?.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, [resolvedTheme]);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.setOption(
      {
        backgroundColor: 'transparent',
        animationDuration: 350,
        ...option,
      },
      { notMerge: true }
    );
  }, [option, resolvedTheme]);

  const downloadPng = () => {
    if (!chartRef.current) return;
    const dataUrl = chartRef.current.getDataURL({
      type: 'png',
      pixelRatio: 2,
      backgroundColor: resolvedTheme === 'dark' ? '#0B1220' : '#FFFFFF',
    });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${title.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}.png`;
    a.click();
  };

  const resetZoom = () => {
    chartRef.current?.dispatchAction({ type: 'dataZoom', start: 0, end: 100 });
  };

  const toggleFullscreen = () => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) {
      wrapperRef.current.requestFullscreen().then(() => setIsFs(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFs(false)).catch(() => {});
    }
  };

  return (
    <div ref={wrapperRef} className={`glass-card p-4 flex flex-col ${className}`}>
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
          {subtitle && <p className="text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>
        <div className="no-print flex items-center gap-1">
          <button
            onClick={resetZoom}
            title="Reset Zoom"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={downloadPng}
            title="Download Grafik PNG"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={toggleFullscreen}
            title="Fullscreen"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition"
          >
            {isFs ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
      <div ref={containerRef} style={{ height: isFs ? '85vh' : height, width: '100%' }} />
    </div>
  );
};
