import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { addDays, formatLongDate, parseISODate, todayISODate } from '../utils/dateUtils';
import { CustomModal } from './CustomModal';
import { IconButton } from './IconButton';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DAY_HEADERS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function toIso(year, monthIndex, day) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function DateSelector({ label, value, onChange, allowFuture = false }) {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  const today = todayISODate();
  const current = parseISODate(value) || today;
  const [viewYear, setViewYear] = useState(Number(current.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(Number(current.slice(5, 7)) - 1);

  const openModal = () => {
    const safe = parseISODate(value) || today;
    setViewYear(Number(safe.slice(0, 4)));
    setViewMonth(Number(safe.slice(5, 7)) - 1);
    setOpen(true);
  };

  const shiftMonth = (delta) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    if (d.getFullYear() < 2000) return;
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const list = [];
    for (let i = 0; i < startOffset; i += 1) list.push(null);
    for (let day = 1; day <= totalDays; day += 1) {
      const iso = toIso(viewYear, viewMonth, day);
      const disabled = (!allowFuture && iso > today) || iso < '2000-01-01';
      list.push({ day, iso, disabled });
    }
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [allowFuture, today, viewMonth, viewYear]);

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text style={{ color: theme.colors.text, fontSize: 13, fontWeight: '700' }}>
          {label}
        </Text>
      ) : null}

      <Pressable
        onPress={openModal}
        style={({ pressed }) => ({
          minHeight: 50,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <Text style={{ color: theme.colors.text, fontSize: 15, fontWeight: '600' }}>
          {formatLongDate(current)}
        </Text>
        <Ionicons name="calendar-outline" size={20} color={theme.colors.accent} />
      </Pressable>

      <CustomModal visible={open} title={label || 'Choose date'} onClose={() => setOpen(false)}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            { id: today, label: 'Today' },
            { id: addDays(today, -1), label: 'Yesterday' },
          ].map((preset) => (
            <Pressable
              key={preset.label}
              onPress={() => {
                onChange(preset.id);
                setOpen(false);
              }}
              style={{
                flex: 1,
                minHeight: 38,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: current === preset.id ? theme.colors.accent : theme.colors.border,
                backgroundColor: current === preset.id ? theme.colors.surfaceSecondary : theme.colors.background,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: theme.colors.text, fontSize: 13, fontWeight: '700' }}>
                {preset.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
          <IconButton
            icon={<Ionicons name="chevron-back" size={18} color={theme.colors.text} />}
            accessibilityLabel="Previous month"
            onPress={() => shiftMonth(-1)}
          />
          <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: '800' }}>
            {MONTHS[viewMonth]} {viewYear}
          </Text>
          <IconButton
            icon={<Ionicons name="chevron-forward" size={18} color={theme.colors.text} />}
            accessibilityLabel="Next month"
            onPress={() => shiftMonth(1)}
          />
        </View>

        <View style={{ flexDirection: 'row', marginTop: 4 }}>
          {DAY_HEADERS.map((d) => (
            <Text
              key={d}
              style={{
                flex: 1,
                textAlign: 'center',
                color: theme.colors.textMuted,
                fontSize: 12,
                fontWeight: '700',
              }}
            >
              {d}
            </Text>
          ))}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((cell, index) => {
            if (!cell) {
              return <View key={`empty-${index}`} style={{ width: '14.285%', height: 40 }} />;
            }
            const selected = cell.iso === current;
            const isToday = cell.iso === today;
            return (
              <Pressable
                key={cell.iso}
                disabled={cell.disabled}
                onPress={() => {
                  onChange(cell.iso);
                  setOpen(false);
                }}
                style={{
                  width: '14.285%',
                  height: 40,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 10,
                  backgroundColor: selected ? theme.colors.accent : 'transparent',
                  borderWidth: isToday && !selected ? 1 : 0,
                  borderColor: theme.colors.accent,
                  opacity: cell.disabled ? 0.3 : 1,
                }}
              >
                <Text
                  style={{
                    color: selected ? theme.colors.accentText : theme.colors.text,
                    fontSize: 14,
                    fontWeight: selected || isToday ? '800' : '600',
                  }}
                >
                  {cell.day}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </CustomModal>
    </View>
  );
}
