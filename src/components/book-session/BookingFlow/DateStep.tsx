'use client';

import { Calendar as AntCalendar, ConfigProvider } from 'antd';
import React from 'react';
import type { Dayjs } from 'dayjs';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';
import dayjs from 'dayjs';
import { hexToRgba } from '@/util/hexToRgba';
import { cn } from '@/lib/utils';

dayjs.extend(isSameOrAfter);

const CELL_GAP = '0.3rem';
const WRAPPER_CLASS = 'calendar-with-cell-gap';
const CELL_RADIUS = '0.3rem';
const CELL_HEIGHT = '40px';
const CALENDAR_PRIMARY = '#049dbf';

const calendarGapStyles = `
.${WRAPPER_CLASS} table {
    border-collapse: separate !important;
    border-spacing: ${CELL_GAP} !important;
}
.${WRAPPER_CLASS} table td {
    padding: ${CELL_GAP} !important;
    vertical-align: top;
}
.${WRAPPER_CLASS} .ant-picker-calendar-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: ${CELL_GAP};
    margin-bottom: ${CELL_GAP};
    width: 100%;
    justify-content: center;
}
.${WRAPPER_CLASS} .ant-picker-calendar-header > *:first-child {
    display: flex;
    flex: 1 1 0;
    min-width: 0;
    gap: ${CELL_GAP};
    align-items: center;
}
.${WRAPPER_CLASS} .ant-picker-calendar-year-select,
.${WRAPPER_CLASS} .ant-picker-calendar-month-select {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    align-items: center;
}
.${WRAPPER_CLASS} .ant-picker-calendar-year-select .ant-select,
.${WRAPPER_CLASS} .ant-picker-calendar-month-select .ant-select {
    width: 100% !important;
    height: ${CELL_HEIGHT} !important;
}
.${WRAPPER_CLASS} .ant-picker-calendar-year-select .ant-select-selector,
.${WRAPPER_CLASS} .ant-picker-calendar-month-select .ant-select-selector {
    height: ${CELL_HEIGHT} !important;
    min-height: ${CELL_HEIGHT} !important;
    width: 100% !important;
    padding: 0.25rem 0.5rem !important;
    border-radius: ${CELL_RADIUS} !important;
    border: 1px solid #d9d9d9 !important;
    background: #fafafa !important;
    display: flex !important;
    align-items: center !important;
}
.${WRAPPER_CLASS} .ant-picker-calendar-mode-switch {
    display: flex;
    align-items: center;
    gap: ${CELL_GAP};
    flex-shrink: 0;
    height: ${CELL_HEIGHT};
}
.${WRAPPER_CLASS} .ant-picker-calendar-mode-switch .ant-radio-button-wrapper {
    height: ${CELL_HEIGHT} !important;
    line-height: ${CELL_HEIGHT} !important;
    padding: 0 0.75rem !important;
    border-radius: ${CELL_RADIUS} !important;
    border: 1px solid #d9d9d9 !important;
    background: #fafafa !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
}
.${WRAPPER_CLASS} .ant-picker-calendar-mode-switch .ant-radio-button-wrapper-checked {
    background: var(--calendar-primary, #1890ff) !important;
    border-color: var(--calendar-primary, #1890ff) !important;
    color: #fff !important;
}
`;

export interface DateStepProps {
  value: Dayjs | null;
  onChange: (date: Dayjs | null) => void;
  availableDates?: string[];
  onMonthChange?: (monthStart: Dayjs) => void;
  loading?: boolean;
  className?: string;
}

export default function DateStep({
  value,
  onChange,
  availableDates = [],
  onMonthChange,
  loading = false,
  className,
}: DateStepProps) {
  const selectedDate = value;
  const availableDateSet = new Set(availableDates);

  const handleDayClick = (current: Dayjs) => {
    onChange(current);
  };

  const cellRender = (current: Dayjs, info?: { type?: string }) => {
    const isMonthView = info?.type === 'month';

    if (isMonthView) {
      const monthLabel = current.format('MMM');
      const baseStyle: React.CSSProperties = {
        padding: '0.25rem',
        height: '40px',
        width: '100%',
        minWidth: 0,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: '0.3rem',
        cursor: 'pointer',
        font: 'inherit',
        border: `1px solid ${CALENDAR_PRIMARY}`,
        backgroundColor: hexToRgba(CALENDAR_PRIMARY, 0.04),
        color: CALENDAR_PRIMARY,
      };
      return (
        <button
          type="button"
          style={baseStyle}
          onClick={() => handleDayClick(current.startOf('month'))}
        >
          {monthLabel}
        </button>
      );
    }

    const today = dayjs().startOf('day');
    const isPast = current.isBefore(today, 'day');
    const isFuture = current.isSameOrAfter(today, 'day');
    const dateKey = current.format('YYYY-MM-DD');
    const isAvailable =
      availableDateSet.size === 0 ? false : availableDateSet.has(dateKey);
    const isDisabled = isPast || !isAvailable || loading;
    const isSelected =
      selectedDate != null &&
      current.format('YYYY-MM-DD') === selectedDate.format('YYYY-MM-DD');

    const style: React.CSSProperties = isSelected
      ? {
          backgroundColor: CALENDAR_PRIMARY,
          color: 'white',
          border: `1px solid ${CALENDAR_PRIMARY}`,
          padding: '0.25rem',
          height: '40px',
          width: '100%',
          minWidth: 0,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          borderRadius: '0.3rem',
          cursor: 'pointer',
          font: 'inherit',
        }
      : {
          backgroundColor:
            isFuture && isAvailable
              ? hexToRgba(CALENDAR_PRIMARY, 0.04)
              : '#fafafa',
          border:
            isFuture && isAvailable
              ? `1px solid ${CALENDAR_PRIMARY}`
              : '0px',
          padding: '0.25rem',
          height: '40px',
          width: '100%',
          minWidth: 0,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          borderRadius: '0.3rem',
          cursor: isDisabled ? 'not-allowed' : 'pointer',
          font: 'inherit',
          color: isFuture && isAvailable ? CALENDAR_PRIMARY : '#000',
          opacity: isDisabled ? 0.5 : 1,
        };

    return (
      <button
        type="button"
        style={style}
        disabled={isDisabled}
        onClick={() => handleDayClick(current)}
      >
        {current.date()}
      </button>
    );
  };

  return (
    <ConfigProvider
      theme={{
        token: { colorPrimary: CALENDAR_PRIMARY },
      }}
    >
      <div className={cn('flex flex-col gap-4', className)}>
        <style>{calendarGapStyles}</style>
        <div
          className={WRAPPER_CLASS}
          style={{
            width: '100%',
            maxWidth: 500,
            minWidth: 200,
            margin: '0 auto',
            ['--calendar-primary' as string]: CALENDAR_PRIMARY,
          }}
        >
                <p className="mb-4 text-base font-medium text-letters">
        Select a date
      </p>
          <AntCalendar
            value={selectedDate ?? dayjs()}
            fullCellRender={cellRender}
            fullscreen={false}
            onPanelChange={(date) => onMonthChange?.(date.startOf('month'))}
          />
        </div>
        
      </div>
    </ConfigProvider>
  );
}
