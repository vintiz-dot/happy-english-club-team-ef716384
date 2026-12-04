import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormShell } from "@/components/admin/people/FormShell";
import { useCreateDialogLock } from "@/components/admin/people/CreateDialog";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { PayRateFields } from "@/components/admin/staff/PayRateFields";
import { payRateError, type PayRateType } from "@/lib/payRate";

export function TeacherForm({ onSuccess, embedded = false }: { onSuccess?: () => void; embedded?: boolean }) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [hourlyRate, setHourlyRate] = useState("200000");
  const [payRateType, setPayRateType] = useState<PayRateType>("hourly");
  const [bio, setBio] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  // The pay-rate problem is said beside the field as well as in the toast (review R1).
  const [rateFieldError, setRateFieldError] = useState<string | null>(null);
  // Ruling 4 (Aurelia ADM r2): the New ... dialog cannot be closed while the save runs.
  useCreateDialogLock(isSubmitting);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!fullName || !email) {
      setNameError(fullName ? null : "Enter the teacher's name.");
      setEmailError(email ? null : "Enter the teacher's email.");
      toast.error("Missing Information", { description: "Please fill in name and email" });
      return;
    }

    const rateError = payRateError(payRateType, hourlyRate);
    setRateFieldError(rateError || null);
    if (rateError) {
      toast.error("Check the pay rate", { description: rateError });
      return;
    }

    setIsSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-teacher', {
        body: {
          fullName,
          email,
          phone,
          hourlyRate,
          payRateType,
          bio
        }
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      // C11 (R14-ADMIN Minor D5): the house toast, kept until "Done" is pressed: the temporary password is shown only
      // here, and the old toast's 5 seconds (sonner's 4) were too short to copy it.
      toast.success("Success", {
        description: `Teacher created. Temp password: ${data.tempPassword}`,
        duration: Infinity,
        cancel: { label: "Done", onClick: () => {} },
      });

      // Reset form
      setFullName("");
      setEmail("");
      setPhone("");
      setHourlyRate("200000");
      setBio("");
      onSuccess?.();
    } catch (error: any) {
      toast.error("Error", { description: error.message || "Failed to create teacher" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormShell embedded={embedded} title="Create New Teacher" icon={UserPlus}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="fullName">Full Name *</Label>
              <Input
                id="fullName"
                value={fullName}
                onChange={(e) => { setFullName(e.target.value); setNameError(null); }}
                placeholder="e.g: Nguyen Van A"
                aria-invalid={nameError ? true : undefined}
                aria-describedby={nameError ? "fullName-error" : undefined}
              />
              {nameError ? <p id="fullName-error" role="alert" className="mt-1 text-hec-small text-hec-danger">{nameError}</p> : null}
            </div>

            <div>
              <Label htmlFor="email">Email *</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setEmailError(null); }}
                placeholder="teacher@example.com"
                aria-invalid={emailError ? true : undefined}
                aria-describedby={emailError ? "email-error" : undefined}
              />
              {emailError ? <p id="email-error" role="alert" className="mt-1 text-hec-small text-hec-danger">{emailError}</p> : null}
            </div>

            <div>
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0901234567"
              />
            </div>

          </div>

          <PayRateFields
            idPrefix="new-teacher-pay"
            payRateType={payRateType}
            onPayRateTypeChange={setPayRateType}
            rate={hourlyRate}
            onRateChange={(next) => { setHourlyRate(next); setRateFieldError(null); }}
          />
          {rateFieldError ? (
            <p role="alert" className="-mt-2 text-hec-small text-hec-danger">
              {rateFieldError}
            </p>
          ) : null}

          <div>
            <Label htmlFor="bio">Bio</Label>
            <Textarea
              id="bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Teacher background and qualifications..."
              rows={3}
            />
          </div>

          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? "Saving..." : "Create Teacher"}
          </Button>
        </form>
    </FormShell>
  );
}
