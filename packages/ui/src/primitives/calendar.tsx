'use client'

import * as React from 'react'
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  isSameMonth,
  isSameDay,
  isToday,
  type Day,
} from 'date-fns'

import { cn } from '../lib/utils.js'
import { Button } from './button.js'

const WEEK: { weekStartsOn: Day } = { weekStartsOn: 1 }

const KEY_STEPS: Record<string, (day: Date) => Date> = {
  ArrowLeft: (day) => addDays(day, -1),
  ArrowRight: (day) => addDays(day, 1),
  ArrowUp: (day) => addDays(day, -7),
  ArrowDown: (day) => addDays(day, 7),
  Home: (day) => startOfWeek(day, WEEK),
  End: (day) => endOfWeek(day, WEEK),
  PageUp: (day) => subMonths(day, 1),
  PageDown: (day) => addMonths(day, 1),
}

export interface CalendarProps {
  selected?: Date
  onSelect?: (date: Date) => void
  disabled?: boolean
  mode?: 'single'
  className?: string
}

export function Calendar({ selected, onSelect, disabled, className }: CalendarProps) {
  const [currentMonth, setCurrentMonth] = React.useState(selected || new Date())
  const [focusedDay, setFocusedDay] = React.useState(selected || new Date())
  const [syncedSelection, setSyncedSelection] = React.useState(selected?.getTime())
  if (selected !== undefined && selected.getTime() !== syncedSelection) {
    setSyncedSelection(selected.getTime())
    setFocusedDay(selected)
    setCurrentMonth(selected)
  }
  const moveFocus = React.useRef(false)
  const dayButtons = React.useRef(new Map<string, HTMLButtonElement>())

  const rovingDay = isSameMonth(focusedDay, currentMonth) ? focusedDay : startOfMonth(currentMonth)

  React.useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    dayButtons.current.get(format(focusedDay, 'yyyy-MM-dd'))?.focus()
  }, [focusedDay, currentMonth])

  const handleGridKeyDown = (event: React.KeyboardEvent<HTMLTableElement>) => {
    const step = KEY_STEPS[event.key]
    if (!step || disabled) return
    event.preventDefault()
    const next = step(rovingDay)
    setFocusedDay(next)
    if (!isSameMonth(next, currentMonth)) setCurrentMonth(next)
    moveFocus.current = true
  }

  const monthStart = startOfMonth(currentMonth)
  const monthEnd = endOfMonth(monthStart)
  const startDate = startOfWeek(monthStart, WEEK)
  const endDate = endOfWeek(monthEnd, WEEK)

  const handlePrevMonth = () => {
    setCurrentMonth(subMonths(currentMonth, 1))
  }

  const handleNextMonth = () => {
    setCurrentMonth(addMonths(currentMonth, 1))
  }

  const handleToday = () => {
    const today = new Date()
    setCurrentMonth(today)
    if (onSelect) {
      onSelect(today)
    }
  }

  const rows: Date[][] = []
  let days: Date[] = []
  let day = startDate

  while (day <= endDate) {
    for (let i = 0; i < 7; i++) {
      days.push(day)
      day = addDays(day, 1)
    }
    rows.push(days)
    days = []
  }

  return (
    <div data-slot="calendar" className={cn('p-3 font-sans', className)}>
      <div className="flex items-center justify-between mb-4">
        <Button
          variant="outline"
          size="icon"
          aria-label="Previous month"
          onClick={handlePrevMonth}
          disabled={disabled}
          type="button"
          className="h-8 w-8"
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 19l-7-7 7-7"
            />
          </svg>
        </Button>
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">{format(currentMonth, 'MMMM yyyy')}</h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleToday}
            disabled={disabled}
            type="button"
            className="h-7 text-xs"
          >
            Today
          </Button>
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label="Next month"
          onClick={handleNextMonth}
          disabled={disabled}
          type="button"
          className="h-8 w-8"
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </Button>
      </div>

      <table className="w-full border-collapse" onKeyDown={handleGridKeyDown}>
        <thead>
          <tr>
            {rows[0]?.map((day) => (
              <th
                key={day.getDay()}
                className="text-muted-foreground text-xs font-normal h-9 w-9 p-0"
              >
                {format(day, 'EEEEEE')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((week, weekIdx) => (
            <tr key={weekIdx}>
              {week.map((day, dayIdx) => {
                const isSelected = selected && isSameDay(day, selected)
                const isCurrentMonth = isSameMonth(day, currentMonth)
                const isDayToday = isToday(day)

                return (
                  <td key={dayIdx} className="p-0 text-center">
                    <Button
                      ref={(element) => {
                        const key = format(day, 'yyyy-MM-dd')
                        if (element) dayButtons.current.set(key, element)
                        else dayButtons.current.delete(key)
                      }}
                      variant="ghost"
                      type="button"
                      tabIndex={isSameDay(day, rovingDay) ? 0 : -1}
                      aria-label={format(day, 'PPPP')}
                      aria-pressed={isSelected === true}
                      aria-current={isDayToday ? 'date' : undefined}
                      onClick={() => {
                        setFocusedDay(day)
                        if (onSelect && !disabled) {
                          onSelect(day)
                        }
                      }}
                      disabled={disabled}
                      className={cn(
                        'h-9 w-9 p-0 font-normal hover:bg-accent',
                        !isCurrentMonth && 'text-muted-foreground opacity-50',
                        isSelected &&
                          'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground',
                        isDayToday && !isSelected && 'bg-accent',
                      )}
                    >
                      {format(day, 'd')}
                    </Button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
