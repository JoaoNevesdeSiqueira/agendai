import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, dateLabel } from "./api";
export function DatePicker({
  today,
  date,
  onChange,
}: {
  today: string;
  date: string;
  onChange: (v: string) => void;
}) {
  const daysAhead = Math.max(
    0,
    (Date.parse(date) - Date.parse(today)) / 86_400_000,
  );
  const first = addDays(today, Math.floor(daysAhead / 5) * 5);
  const previous = addDays(first, -5);
  return (
    <div className="dateBox">
      <div className="dateHead">
        <label className="dateInput">
          <CalendarDays size={18} />
          {dateLabel(date, { month: "long", year: "numeric" })}
          <input
            aria-label="Escolher outra data"
            type="date"
            min={today}
            value={date}
            onChange={(e) => {
              const v = e.target.value;
              if (v && v >= today) onChange(v);
            }}
          />
        </label>
        <div className="arrows">
          <button
            aria-label="Dias anteriores"
            disabled={first <= today}
            onClick={() => onChange(previous < today ? today : previous)}
          >
            <ChevronLeft />
          </button>
          <button
            aria-label="Próximos dias"
            onClick={() => onChange(addDays(first, 5))}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="days" role="group" aria-label="Escolha o dia">
        {Array.from({ length: 5 }, (_, i) => addDays(first, i)).map((day) => (
          <button
            key={day}
            aria-pressed={day === date}
            aria-label={dateLabel(day, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
            onClick={() => onChange(day)}
          >
            <small>
              {dateLabel(day, { weekday: "short" }).replace(".", "")}
            </small>
            <strong>{day.slice(-2)}</strong>
          </button>
        ))}
      </div>
    </div>
  );
}
