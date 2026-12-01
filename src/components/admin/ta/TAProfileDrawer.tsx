import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Save, Mail, Phone, DollarSign, GraduationCap, Calendar, Clock, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { TAClassAssignment } from "./TAClassAssignment";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PayRateHistory } from "@/components/admin/staff/PayRateHistory";
import { describeRate } from "@/lib/payRate";
import { teacherPayrollView } from "@/lib/teacherPayrollView";
import { Money } from "@/components/aurelia";
import { monthKey, nowBangkok } from "@/lib/date";

interface TAProfileDrawerProps {
  ta: any;
  onClose: () => void;
}

export function TAProfileDrawer({ ta, onClose }: TAProfileDrawerProps) {
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(() => monthKey()) /* the school's month (Hanoi), not UTC's: checkpoint 7 review */;

  useEffect(() => {
    if (ta) {
      setFullName(ta.full_name || "");
      setEmail(ta.email || "");
      setPhone(ta.phone || "");
      setBio(ta.bio || "");
      setIsActive(ta.is_active ?? true);
    }
  }, [ta]);

  // The TA's month as calculate-payroll reports it (AGENTS.md: payroll is
  // computed in ONE place). This used to price the month here, at the TA
  // row's rate of TODAY, over every Held lesson the TA was rostered on -
  // including lessons they were marked absent from, which the function does
  // not pay. Now nothing is priced in the browser: the figures are the
  // function's, through the same view the teacher screens use, picked by
  // id. A closed month shows what it was paid at.
  const { data: taView, isError: taStatsFailed } = useQuery({
    queryKey: ["ta-stats", ta?.id, selectedMonth],
    enabled: !!ta?.id,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("calculate-payroll", {
        body: { month: selectedMonth, teacherId: ta.id },
      });
      if (error) throw error;
      return teacherPayrollView(data, ta.id);
    },
  });
  // A figure the function did not send is "figure unavailable", never 0.
  // A TA the function answered for with no row had no paid lessons.
  const taFigures = taView?.found
    ? taView
    : taView?.answered
      ? { ...taView, heldSessions: 0, scheduledSessions: 0, totalHours: 0, earned: 0 }
      : null;
  const unavailable = <span title="Figure unavailable"><span aria-hidden="true">—</span><span className="sr-only">Figure unavailable</span></span>;

  const handleSave = async () => {
    if (!ta?.id) return;
    setIsSaving(true);
    try {
      // The rate is not written here. PayRateHistory records it against a
      // date and syncs these columns itself, so saving them from this form
      // too would undo a future-dated change the moment someone edited a
      // phone number.
      const { error } = await supabase
        .from("teaching_assistants")
        .update({
          full_name: fullName,
          email,
          phone,
          bio,
          is_active: isActive,
          updated_at: new Date().toISOString(),
        })
        .eq("id", ta.id);
      if (error) throw error;
      toast.success("Teaching assistant updated");
      queryClient.invalidateQueries({ queryKey: ["teaching-assistants"] });
    } catch (error: any) {
      toast.error(error.message || "Failed to update");
    } finally {
      setIsSaving(false);
    }
  };

  const monthOptions = [];
  // The school's months (Hanoi), not UTC's, and no day-31 overflow (checkpoint 7 review).
  for (let i = -3; i <= 3; i++) monthOptions.push(nowBangkok().startOf("month").add(i, "month").format("YYYY-MM"));

  if (!ta) return null;

  return (
    <Sheet open={!!ta} onOpenChange={onClose}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto p-0">
        {/* Header */}
        <div className="p-6 border-b border-hec-line bg-hec-surface">
          <div className="flex items-start gap-4">
            <Avatar className="h-14 w-14 ring-2 ring-border">
              <AvatarFallback className="text-lg bg-hec-sunken text-hec-ink">
                {ta.full_name?.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <SheetTitle className="text-xl">{ta.full_name}</SheetTitle>
                <Badge variant={ta.is_active ? "default" : "secondary"}>
                  {ta.is_active ? "Active" : "Inactive"}
                </Badge>
                {ta.user_id && <Badge variant="outline" className="text-xs">Has Account</Badge>}
              </div>
              <SheetDescription className="flex flex-col gap-0.5">
                {ta.email && <span className="flex items-center gap-1.5"><Mail className="h-3 w-3" />{ta.email}</span>}
                {ta.phone && <span className="flex items-center gap-1.5"><Phone className="h-3 w-3" />{ta.phone}</span>}
                <span className="flex items-center gap-1.5"><DollarSign className="h-3 w-3" />{describeRate(ta)}</span>
              </SheetDescription>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="p-4">
          <Tabs defaultValue="schedule" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="schedule">
                <GraduationCap className="h-4 w-4 mr-1.5" />
                Schedule
              </TabsTrigger>
              <TabsTrigger value="payroll">
                <DollarSign className="h-4 w-4 mr-1.5" />
                Payroll
              </TabsTrigger>
              <TabsTrigger value="edit">
                <Save className="h-4 w-4 mr-1.5" />
                Edit Info
              </TabsTrigger>
            </TabsList>

            {/* Schedule & Assignment Tab */}
            <TabsContent value="schedule" className="mt-4">
              <TAClassAssignment taId={ta.id} />
            </TabsContent>

            {/* Payroll Tab */}
            <TabsContent value="payroll" className="mt-4 space-y-4">
              <div className="flex justify-end">
                <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                  <SelectTrigger className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {monthOptions.map(m => (
                      <SelectItem key={m} value={m}>
                        {new Date(m + "-01").toLocaleDateString("en-US", { year: "numeric", month: "long" })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {taFigures?.closed && (
                <p className="text-xs text-muted-foreground">
                  This month is closed: the totals are what it was paid at.
                </p>
              )}
              {taFigures?.monthLocked && !taFigures.closed && taFigures.found && (
                <p className="text-xs text-muted-foreground">
                  This month is closed, but nothing was recorded for this assistant when it closed: the figures are calculated now, not what was paid.
                </p>
              )}
              {taStatsFailed && (
                <p className="text-xs text-muted-foreground">Payroll figures could not be loaded for this month.</p>
              )}
              <div className="grid gap-3 grid-cols-2">
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription className="flex items-center gap-1.5 text-xs">
                      <Calendar className="h-3.5 w-3.5" />
                      Total Sessions
                    </CardDescription>
                    {/* The lessons the TA is paid for, held or still to come
                        (calculate-payroll's projected set) - not every row
                        they are rostered on, cancelled and absent included. */}
                    <CardTitle className="text-2xl">{taFigures ? taFigures.heldSessions + taFigures.scheduledSessions : unavailable}</CardTitle>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription className="flex items-center gap-1.5 text-xs">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Held Sessions
                    </CardDescription>
                    <CardTitle className="text-2xl">{taFigures ? taFigures.heldSessions : unavailable}</CardTitle>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription className="flex items-center gap-1.5 text-xs">
                      <Clock className="h-3.5 w-3.5" />
                      {/* Hours are what an hourly TA is paid on; for a
                          per-session TA they are a fact that does not drive
                          the money, so the count of lessons leads instead.
                          The basis is the month's, as the function reports it. */}
                      {taFigures?.payBasis === "per_session" ? "Lessons Paid" : "Hours Worked"}
                    </CardDescription>
                    <CardTitle className="text-2xl">
                      {!taFigures
                        ? unavailable
                        : taFigures.payBasis === "per_session"
                          ? `${taFigures.heldSessions} ${taFigures.heldSessions === 1 ? "session" : "sessions"}`
                          : `${+taFigures.totalHours.toFixed(2)} h`}
                    </CardTitle>
                  </CardHeader>
                </Card>
                {/* The whole figure, never "1620K" (C5, R7 Minor 7 carried in R8): the money card spans
                    both columns so the amount always fits whole, through the one formatter. */}
                <Card className="col-span-2">
                  <CardHeader className="pb-2">
                    <CardDescription className="flex items-center gap-1.5 text-xs">
                      <DollarSign className="h-3.5 w-3.5" />
                      Earnings
                    </CardDescription>
                    <CardTitle className="text-hec-h3">{taFigures && taFigures.earned !== null ? <Money amount={taFigures.earned} /> : unavailable}</CardTitle>
                  </CardHeader>
                </Card>
              </div>
            </TabsContent>

            {/* Edit Info Tab */}
            <TabsContent value="edit" className="mt-4 space-y-4">
              <div>
                <Label htmlFor="ta-fullName">Full Name</Label>
                <Input id="ta-fullName" value={fullName} onChange={e => setFullName(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="ta-email">Email</Label>
                <Input id="ta-email" type="email" value={email} onChange={e => setEmail(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="ta-phone">Phone</Label>
                <Input id="ta-phone" value={phone} onChange={e => setPhone(e.target.value)} />
              </div>
              <PayRateHistory
                staffId={ta.id}
                staffType="assistant"
                staff={ta}
              />
              <div>
                <Label htmlFor="ta-bio">Bio</Label>
                <Textarea id="ta-bio" value={bio} onChange={e => setBio(e.target.value)} rows={3} />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="ta-active">Active Status</Label>
                <Switch id="ta-active" checked={isActive} onCheckedChange={setIsActive} />
              </div>
              <Button onClick={handleSave} disabled={isSaving} className="w-full">
                <Save className="h-4 w-4 mr-2" />
                {isSaving ? "Saving..." : "Save Changes"}
              </Button>
            </TabsContent>
          </Tabs>
        </div>
      </SheetContent>
    </Sheet>
  );
}
