import { AccountInfoManager } from "@/components/admin/AccountInfoManager";
import { AdminProfileCard } from "@/components/admin/AdminProfileCard";
import { AdminSecurityCard } from "@/components/admin/AdminSecurityCard";
import { Page, PageHeader, Section } from "@/components/aurelia";

const AccountInfoTab = () => {
  return (
    <Page variant="reading">
      <PageHeader
        eyebrow="Settings"
        title="Account and security"
        description="Who you are signed in as, how this browser unlocks the admin area, and the school details printed on invoices."
      />

      {/* Ordered the way the questions actually come up: who am I, how do
          I get in, then the school's payment details. */}
      <Section
        divided={false}
        title="My profile"
        description="Who you are signed in as on this device, and the name your actions are recorded under."
      >
        <AdminProfileCard />
      </Section>

      <Section
        title="Sign-in security"
        description="The passcode and the trusted devices that unlock the admin area."
      >
        <AdminSecurityCard />
      </Section>

      <Section
        title="School payment details"
        description="The organization name, address, bank account and VietQR code shown on invoices."
      >
        <AccountInfoManager />
      </Section>
    </Page>
  );
};

export default AccountInfoTab;
