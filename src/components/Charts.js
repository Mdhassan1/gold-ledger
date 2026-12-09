import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { formatINR } from '../utils/goldCalculations';

export function DailyIncomeChart({ days = [] }) {
  const { theme } = useTheme();
  const visible = days.slice(-10);
  const maxPaise = visible.reduce((max, item) => Math.max(max, Number(item.paise || 0)), 0);

  if (!visible.length || maxPaise === 0) {
    return null;
  }

  const width = 320;
  const chartHeight = 120;
  const labelHeight = 22;
  const slotWidth = width / visible.length;
  const barWidth = Math.max(10, Math.min(24, slotWidth * 0.56));

  return (
    <View
      style={{
        padding: 14,
        borderRadius: 16,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: theme.colors.text, fontSize: 14, fontWeight: '800' }}>
          Collections trend
        </Text>
        <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>
          Peak {formatINR(maxPaise)}
        </Text>
      </View>

      <Svg width="100%" height={chartHeight + labelHeight} viewBox={`0 0 ${width} ${chartHeight + labelHeight}`}>
        <Line
          x1={0}
          y1={chartHeight}
          x2={width}
          y2={chartHeight}
          stroke={theme.colors.border}
          strokeWidth={1}
        />
        {visible.map((item, idx) => {
          const val = Number(item.paise || 0);
          const barHeight = val > 0 ? Math.max(6, Math.round((val / maxPaise) * (chartHeight - 12))) : 0;
          const x = idx * slotWidth + (slotWidth - barWidth) / 2;
          const y = chartHeight - barHeight;
          const labelX = idx * slotWidth + slotWidth / 2;
          return (
            <React.Fragment key={item.day}>
              {barHeight > 0 ? (
                <Rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barHeight}
                  rx={4}
                  fill={theme.colors.accent}
                />
              ) : null}
              <SvgText
                x={labelX}
                y={chartHeight + 15}
                fontSize={10}
                fontWeight="600"
                fill={theme.colors.textMuted}
                textAnchor="middle"
              >
                {item.shortLabel || item.label}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}
