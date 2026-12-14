import React, { useState } from 'react';
import type { AffiliateChartSeries } from '../../types/influencerAffiliate';
import { formatINR } from '../../utils/currency';

interface AffiliateChartsProps {
  charts: AffiliateChartSeries;
}

const BarSeriesCard: React.FC<{
  title: string;
  subtitle: string;
  items: Array<{ label: string; primary: number; secondary?: number; formattedPrimary: string; formattedSecondary?: string }>;
  primaryColor: string;
  secondaryColor?: string;
  primaryLabel: string;
  secondaryLabel?: string;
}> = ({ title, subtitle, items, primaryColor, secondaryColor, primaryLabel, secondaryLabel }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxVal = Math.max(
    1,
    ...items.map((d) => Math.max(d.primary || 0, d.secondary || 0))
  );

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 p-4 flex flex-col">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <h4 className="text-[13px] font-semibold text-slate-900">{title}</h4>
          <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-600 shrink-0">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs inline-block" style={{ backgroundColor: primaryColor }} />
            {primaryLabel}
          </span>
          {secondaryLabel && secondaryColor && (
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs inline-block" style={{ backgroundColor: secondaryColor }} />
              {secondaryLabel}
            </span>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="h-40 flex items-center justify-center text-xs text-slate-400">
          No data in selected date range
        </div>
      ) : (
        <div className="relative">
          <div className="h-44 flex items-end gap-1.5 pt-6 pb-2 border-b border-slate-100 overflow-x-auto">
            {items.map((item, idx) => {
              const h1 = Math.max(3, Math.round((item.primary / maxVal) * 124));
              const h2 = item.secondary !== undefined ? Math.max(3, Math.round((item.secondary / maxVal) * 124)) : 0;
              const isHover = hoveredIdx === idx;
              return (
                <div
                  key={`${item.label}-${idx}`}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="flex-1 min-w-[24px] flex flex-col items-center justify-end h-full relative group"
                >
                  {isHover && (
                    <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap bg-slate-900 text-white text-[10px] font-medium px-2 py-1 rounded-md shadow-sm pointer-events-none">
                      <div className="font-semibold">{item.label}</div>
                      <div>{primaryLabel}: {item.formattedPrimary}</div>
                      {secondaryLabel && item.formattedSecondary && (
                        <div>{secondaryLabel}: {item.formattedSecondary}</div>
                      )}
                    </div>
                  )}
                  <div className="flex items-end gap-0.5 w-full justify-center">
                    <div
                      className="w-2.5 sm:w-3 rounded-t-xs transition-opacity"
                      style={{
                        height: `${h1}px`,
                        backgroundColor: primaryColor,
                        opacity: hoveredIdx === null || isHover ? 1 : 0.45,
                      }}
                    />
                    {secondaryColor && item.secondary !== undefined && (
                      <div
                        className="w-2.5 sm:w-3 rounded-t-xs transition-opacity"
                        style={{
                          height: `${h2}px`,
                          backgroundColor: secondaryColor,
                          opacity: hoveredIdx === null || isHover ? 1 : 0.45,
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1.5 tabular-nums">
            <span>{items[0]?.label}</span>
            {items.length > 2 && <span>{items[Math.floor(items.length / 2)]?.label}</span>}
            <span>{items[items.length - 1]?.label}</span>
          </div>
        </div>
      )}
    </div>
  );
};

const LineTrendCard: React.FC<{
  title: string;
  subtitle: string;
  points: Array<{ label: string; value: number; formatted: string }>;
  strokeColor: string;
}> = ({ title, subtitle, points, strokeColor }) => {
  const [hovered, setHovered] = useState<number | null>(null);
  const w = 420;
  const h = 150;
  const padX = 18;
  const padY = 18;
  const maxV = Math.max(1, ...points.map((p) => p.value));

  const coords = points.map((pt, i) => {
    const x = points.length <= 1 ? w / 2 : padX + (i / (points.length - 1)) * (w - padX * 2);
    const y = h - padY - (pt.value / maxV) * (h - padY * 2);
    return { ...pt, x, y };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const area =
    coords.length > 1
      ? `M ${coords[0].x},${h - padY} L ${coords.map((c) => `${c.x},${c.y}`).join(' L ')} L ${coords[coords.length - 1].x},${h - padY} Z`
      : '';

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 p-4 flex flex-col">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <h4 className="text-[13px] font-semibold text-slate-900">{title}</h4>
          <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        {hovered !== null && coords[hovered] && (
          <div className="text-right tabular-nums">
            <div className="text-[11px] font-semibold text-slate-900">{coords[hovered].formatted}</div>
            <div className="text-[10px] text-slate-500">{coords[hovered].label}</div>
          </div>
        )}
      </div>

      {points.length === 0 ? (
        <div className="h-40 flex items-center justify-center text-xs text-slate-400">
          No trend data in selected range
        </div>
      ) : (
        <>
          <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-40 overflow-visible">
            {[0.25, 0.5, 0.75, 1].map((g) => (
              <line
                key={g}
                x1={padX}
                x2={w - padX}
                y1={h - padY - g * (h - padY * 2)}
                y2={h - padY - g * (h - padY * 2)}
                stroke="#f1f5f9"
                strokeWidth="1"
              />
            ))}
            {area && <path d={area} fill={strokeColor} fillOpacity="0.08" />}
            {polyline && (
              <polyline
                fill="none"
                stroke={strokeColor}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={polyline}
              />
            )}
            {coords.map((c, idx) => (
              <circle
                key={`${c.label}-${idx}`}
                cx={c.x}
                cy={c.y}
                r={hovered === idx ? 4.5 : 3}
                fill={hovered === idx ? strokeColor : '#ffffff'}
                stroke={strokeColor}
                strokeWidth="2"
                className="cursor-pointer"
                onMouseEnter={() => setHovered(idx)}
                onMouseLeave={() => setHovered(null)}
              />
            ))}
          </svg>
          <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1 tabular-nums">
            <span>{points[0]?.label}</span>
            {points.length > 2 && <span>{points[Math.floor(points.length / 2)]?.label}</span>}
            <span>{points[points.length - 1]?.label}</span>
          </div>
        </>
      )}
    </div>
  );
};

export const AffiliateCharts: React.FC<AffiliateChartsProps> = ({ charts }) => {
  const daily = (charts.dailyClicksVsOrders || []).slice(-14);
  const maxCatRevenue = Math.max(1, ...(charts.categorySales || []).map((c) => c.revenue));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <BarSeriesCard
        title="Daily clicks vs orders"
        subtitle="Referral clicks and attributed orders by day"
        primaryLabel="Clicks"
        secondaryLabel="Orders"
        primaryColor="#0F7652"
        secondaryColor="#334155"
        items={daily.map((d) => ({
          label: d.date.slice(5),
          primary: d.clicks,
          secondary: d.orders,
          formattedPrimary: String(d.clicks),
          formattedSecondary: String(d.orders),
        }))}
      />

      <LineTrendCard
        title="Sales performance"
        subtitle="Daily attributed order revenue (net of cancellations)"
        strokeColor="#0F7652"
        points={daily.map((d) => ({
          label: d.date.slice(5),
          value: d.revenue,
          formatted: formatINR(d.revenue),
        }))}
      />

      <BarSeriesCard
        title="Commission earnings"
        subtitle="Daily attributed commission earned"
        primaryLabel="Commission"
        primaryColor="#0F7652"
        items={daily.map((d) => ({
          label: d.date.slice(5),
          primary: d.commission,
          formattedPrimary: formatINR(d.commission),
        }))}
      />

      <LineTrendCard
        title="Conversion rate trend"
        subtitle="Percentage of referral clicks converting into orders"
        strokeColor="#0284C7"
        points={daily.map((d) => {
          const rate = d.clicks > 0 ? Math.round((d.orders / d.clicks) * 10000) / 100 : 0;
          return {
            label: d.date.slice(5),
            value: rate,
            formatted: `${rate.toFixed(2)}%`,
          };
        })}
      />

      {/* Category-wise Sales Breakdown */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-4">
        <div className="mb-3">
          <h4 className="text-[13px] font-semibold text-slate-900">Category-wise sales &amp; commission</h4>
          <p className="text-[11px] text-slate-500 mt-0.5">Attributed revenue split across electronics categories</p>
        </div>
        {(charts.categorySales || []).length === 0 ? (
          <div className="h-40 flex items-center justify-center text-xs text-slate-400">No category orders yet</div>
        ) : (
          <div className="space-y-3">
            {charts.categorySales.slice(0, 7).map((cat) => {
              const pct = Math.max(4, Math.round((cat.revenue / maxCatRevenue) * 100));
              return (
                <div key={cat.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 truncate">{cat.category}</span>
                    <span className="text-slate-600 tabular-nums shrink-0 ml-2">
                      {formatINR(cat.revenue)} · <span className="text-[#0F7652] font-medium">{formatINR(cat.commission)} comm</span> ({cat.orders})
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#0F7652] rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Monthly Payout History */}
      <BarSeriesCard
        title="Monthly payout history"
        subtitle="Settled vs requested withdrawal volume by month"
        primaryLabel="Paid"
        secondaryLabel="Requested"
        primaryColor="#0F7652"
        secondaryColor="#D97706"
        items={(charts.monthlyPayouts || []).map((m) => ({
          label: m.month,
          primary: m.paid,
          secondary: m.requested,
          formattedPrimary: formatINR(m.paid),
          formattedSecondary: formatINR(m.requested),
        }))}
      />
    </div>
  );
};
