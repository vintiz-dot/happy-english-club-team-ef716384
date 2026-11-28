import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ErrorState, Section, SkeletonCard } from "@/components/aurelia";
import { Fact, FactList, shortDate } from "@/components/admin/profile/profileKit";

interface StudentAccountInfoProps {
  studentId: string;
}

/**
 * Read-only account information from cloud DB
 * Respects RLS - students can only see their own data
 */
export function StudentAccountInfo({ studentId }: StudentAccountInfoProps) {
  const { data: studentData, isLoading: studentLoading, isError: studentFailed, refetch: refetchStudent, isFetching: studentFetching } = useQuery({
    queryKey: ['student-account-info', studentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('students')
        .select(`
          id,
          full_name,
          email,
          phone,
          date_of_birth,
          family:families(
            id,
            name,
            email,
            phone,
            address
          ),
          enrollments(
            id,
            class:classes(
              id,
              name
            )
          )
        `)
        .eq('id', studentId)
        .single();

      if (error) throw error;
      return data;
    },
  });

  const { data: bankInfo, isLoading: bankLoading, isError: bankFailed } = useQuery({
    queryKey: ['bank-info'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_info')
        .select('*')
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });

  if (studentLoading || bankLoading) {
    return <SkeletonCard lines={5} label="Loading account information" />;
  }

  if (studentFailed) {
    return (
      <ErrorState
        title="The account information could not be loaded"
        body="Nothing was changed."
        onRetry={() => void refetchStudent()}
        retrying={studentFetching}
      />
    );
  }

  const family = studentData?.family ? (Array.isArray(studentData.family) ? studentData.family[0] : studentData.family) : null;
  const classes = studentData?.enrollments?.map(e => {
    const classData = e.class ? (Array.isArray(e.class) ? e.class[0] : e.class) : null;
    return classData?.name;
  }).filter(Boolean) || [];

  return (
    <div className="space-y-8">
      {/* Student information */}
      <Section title="Student" size="md" description="Personal details and enrollment" divided={false}>
        <FactList>
          <Fact label="Full name">{studentData?.full_name}</Fact>
          {studentData?.date_of_birth && <Fact label="Date of birth" numeric>{shortDate(studentData.date_of_birth)}</Fact>}
          {studentData?.email && <Fact label="Email">{studentData.email}</Fact>}
          {studentData?.phone && <Fact label="Phone" numeric>{studentData.phone}</Fact>}
          {classes.length > 0 && (
            <Fact label="Enrolled classes" className="sm:col-span-2">
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {classes.map((className, idx) => (
                  <li key={idx}>{className}</li>
                ))}
              </ul>
            </Fact>
          )}
        </FactList>
      </Section>

      {/* Family information */}
      {family && (
        <Section title="Family and guardian" size="md" description="Billing and contact details">
          <FactList>
            <Fact label="Family name">{family.name}</Fact>
            {family.email && <Fact label="Email">{family.email}</Fact>}
            {family.phone && <Fact label="Phone" numeric>{family.phone}</Fact>}
            {family.address && <Fact label="Address"><span className="whitespace-pre-line">{family.address}</span></Fact>}
          </FactList>
        </Section>
      )}

      {/* Bank information (read-only) */}
      {bankFailed ? (
        <Section title="Payment information" size="md">
          <p role="alert" className="text-hec-small text-hec-danger">
            The bank details could not be loaded. The rest of this page is unaffected.
          </p>
        </Section>
      ) : bankInfo ? (
        <Section title="Payment information" size="md" description="Bank details for tuition payment">
          <FactList>
            {bankInfo.org_name && <Fact label="Organization" className="sm:col-span-2">{bankInfo.org_name}</Fact>}
            <Fact label="Bank name">{bankInfo.bank_name}</Fact>
            <Fact label="Account number" numeric>{bankInfo.account_number}</Fact>
            <Fact label="Account name" className="sm:col-span-2">{bankInfo.account_name}</Fact>
          </FactList>
          <p className="mt-4 text-hec-caption text-hec-ink-soft">
            Use these details for bank transfer payments. Please include your student name and invoice number as reference.
          </p>
        </Section>
      ) : null}
    </div>
  );
}
