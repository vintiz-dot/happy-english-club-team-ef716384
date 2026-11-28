/**
 * Save a month's final standings (reset-monthly-leaderboard). Changes no
 * points. Rendered under Admin home > Points administration and on Teachers >
 * Leaderboard, so it carries its own heading and no card.
 *
 * The call is unchanged; only the words and the confirm's labels changed
 * (DESIGN_SYSTEM s.14: each button says what it does).
 */
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { Archive, Info, Loader2 } from "lucide-react";
import { dayjs, monthKey } from "@/lib/date";

/** "November 2026" for a "2026-11" key; anything else as typed. */
const monthWords = (key: string) => (/^[0-9]{4}-[0-9]{2}$/.test(key) ? dayjs(key + "-01").format("MMMM YYYY") : key);

export function LeaderboardResetControl() {
  const [targetMonth, setTargetMonth] = useState(monthKey());
  const [isResetting, setIsResetting] = useState(false);
  const { toast } = useToast();
  const monthId = useId();
  const helpId = useId();

  const handleReset = async () => {
    setIsResetting(true);
    try {
      const { data, error } = await supabase.functions.invoke("reset-monthly-leaderboard", {
        body: { targetMonth },
      });

      if (error) throw error;

      toast({
        title: "Standings saved",
        description: `Saved ${data.archived} final standings for ${monthWords(targetMonth)}. No points were changed.`,
      });
    } catch (error: any) {
      toast({
        title: "The standings were not saved",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="min-w-0 space-y-4">
      <div className="space-y-1">
        <h3 className="flex items-center gap-2 font-display text-hec-h2 font-medium text-hec-ink">
          <Archive className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
          Save a month's standings
        </h3>
        <p className="max-w-prose text-hec-small text-hec-ink-soft">
          Each month already has its own board, so nothing needs resetting. This saves a month's final places (with ties) and the class champions. It changes no points.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor={monthId} className="text-hec-small font-medium text-hec-ink">
          Month to save
        </Label>
        <Input
          id={monthId}
          type="month"
          value={targetMonth}
          onChange={(e) => setTargetMonth(e.target.value)}
          max={monthKey()}
          aria-describedby={helpId}
          className="sm:max-w-xs"
        />
        <p id={helpId} className="text-hec-caption text-hec-ink-soft">
          This month is {monthWords(monthKey())}.
        </p>
      </div>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" className="w-full sm:w-auto" disabled={isResetting}>
            {isResetting ? <Loader2 className="animate-spin" aria-hidden /> : <Archive aria-hidden />}
            {isResetting ? "Saving the standings…" : `Save the standings for ${monthWords(targetMonth)}`}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Save the standings for {monthWords(targetMonth)}?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <ul className="list-disc space-y-1 pl-5">
                  <li>Every class's final places for {monthWords(targetMonth)} are saved.</li>
                  <li>Each class's champion is saved.</li>
                  <li>No points change.</li>
                </ul>
                <p>Saving again replaces that month's saved standings.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep the saved standings</AlertDialogCancel>
            <AlertDialogAction onClick={handleReset}>
              Save the standings
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="flex items-start gap-2 rounded-hec-md bg-hec-sunken p-3 text-hec-small text-hec-ink-soft">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <p>
          A scheduled job can save last month's standings on the 1st of each month. Boards, the TV champions and premium avatars work without it.
        </p>
      </div>
    </div>
  );
}
