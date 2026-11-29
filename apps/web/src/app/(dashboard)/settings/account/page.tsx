import { UserRound, Bell, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IdentityForm } from "@/components/auth/identity-form";
import { NotificationPreferenceForm } from "@/components/notifications/notification-controls";
import {
  confirmationField,
  nameField,
  passwordField,
} from "@/lib/identity-fields";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import type { NotificationPreferences } from "@/lib/notifications";

export default async function AccountSettings() {
  const [account, response] = await Promise.all([
    currentAccount(),
    authenticatedGet("/auth/notification-preferences"),
  ]);
  if (!response.ok) throw new Error("Unable to load notification preferences.");
  const preferences: NotificationPreferences = await response.json();
  return (
    <div className="settings-page transaction-page space-y-7">
      <header>
        <p className="transaction-eyebrow">Your personal workspace</p>
        <h1 className="transaction-title">Account settings</h1>
        <p className="transaction-description">
          Manage your profile, email preferences, and account security.
        </p>
      </header>
      <Card className="settings-panel">
        <div>
          <span className="settings-section-icon">
            <UserRound size={20} aria-hidden="true" />
          </span>
          <h2>Profile</h2>
          <p className="settings-panel-description">
            How your name appears across your workspace.
          </p>
          <p className="settings-email">
            <span>Sign-in email</span>
            {account.email}
          </p>
        </div>
        <IdentityForm
          appearance="settings"
          fields={[{ ...nameField, value: account.name }]}
          endpoint="/auth/me"
          method="PATCH"
          submit="Save name"
          success="Name saved."
        />
      </Card>
      <Card className="settings-panel">
        <div>
          <span className="settings-section-icon">
            <Bell size={20} aria-hidden="true" />
          </span>
          <h2>Notification emails</h2>
          <p className="settings-panel-description">
            Choose which operational updates to receive by email.
          </p>
        </div>
        <NotificationPreferenceForm preferences={preferences} />
      </Card>
      <Card className="settings-panel">
        <div>
          <span className="settings-section-icon">
            <ShieldCheck size={20} aria-hidden="true" />
          </span>
          <h2>Change password</h2>
          <p className="settings-panel-description">
            Changing your password signs you out on every device.
          </p>
        </div>
        <IdentityForm
          appearance="settings"
          fields={[
            {
              ...passwordField,
              name: "current_password",
              label: "Current password",
              minimum: 1,
              autoComplete: "current-password",
            },
            { ...passwordField, label: "New password" },
            confirmationField,
          ]}
          endpoint="/auth/change-password"
          submit="Change password"
          next="/login"
        />
      </Card>
    </div>
  );
}
