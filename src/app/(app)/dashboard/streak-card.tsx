import { Check, Flame } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { streakLabel, type Streak } from "@/lib/streak";
import { cn } from "@/lib/utils";

const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function message({ weeks, recordedThisWeek }: Streak) {
  if (weeks === 0) {
    return {
      title: "Mulai rutin mencatat",
      desc: "Cukup satu catatan tiap minggu. Lagi hemat beberapa hari pun tidak apa-apa.",
    };
  }
  return {
    title: weeks === 1 ? "Minggu pertama mencatat" : streakLabel(weeks),
    desc: recordedThisWeek
      ? "Minggu ini sudah terisi. Hari tanpa catatan tidak memutusnya."
      : "Catat sekali saja minggu ini supaya tetap lanjut.",
  };
}

export function StreakCard({
  streak,
  today,
  className,
}: {
  streak: Streak;
  today: string;
  className?: string;
}) {
  const { title, desc } = message(streak);

  return (
    <Card className={className}>
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
              streak.recordedThisWeek
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground"
            )}
          >
            <Flame className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-semibold">{title}</p>
            <p className="text-sm text-muted-foreground">{desc}</p>
          </div>
        </div>
        <ol
          aria-label="Catatan minggu ini"
          className="flex shrink-0 justify-between gap-2"
        >
          {streak.days.map(({ date, recorded }, i) => (
            <li
              key={date}
              aria-current={date === today ? "date" : undefined}
              className={cn(
                "flex flex-col items-center gap-1.5 text-xs text-muted-foreground",
                date === today && "font-semibold text-foreground"
              )}
            >
              {DAYS[i]}
              <span
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full",
                  recorded ? "bg-primary text-primary-foreground" : "bg-muted",
                  date === today && !recorded && "ring-2 ring-primary/50"
                )}
              >
                {recorded && <Check className="h-4 w-4" aria-hidden="true" />}
                <span className="sr-only">
                  {recorded ? "ada catatan" : "tidak ada catatan"}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
