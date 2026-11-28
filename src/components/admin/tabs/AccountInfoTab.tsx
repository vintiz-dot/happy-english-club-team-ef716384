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
        description="The admin area asks you to confirm it's you once per browser session. These are the devices and the passcode it accepts."
      >
        <AdminSecurityCard />
      </Section>

      <Section
        title="School payment details"
        description="The organisation name, address, bank account and VietQR code printed on every invoice a family receives."
      >
        <AccountInfoManager />
      </Section>
    </Page>
  );
};

export default AccountInfoTab;
