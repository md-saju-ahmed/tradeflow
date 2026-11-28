import { IdentityForm } from "@/components/identity-form";
import { NotificationPreferenceForm } from "@/components/notification-controls";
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
    <div className="max-w-lg space-y-6">
      <h1 className="text-3xl font-semibold">Account settings</h1>
      <section className="space-y-4 rounded-lg border bg-card p-6">
        <h2 className="text-lg font-semibold">Profile</h2>
        <p className="break-words text-sm text-muted-foreground">
          Sign-in email: {account.email}
        </p>
        <IdentityForm
          fields={[{ ...nameField, value: account.name }]}
          endpoint="/auth/me"
          method="PATCH"
          submit="Save name"
          success="Name saved."
        />
      </section>
      <section className="space-y-4 rounded-lg border bg-card p-6">
        <h2 className="text-lg font-semibold">Notification emails</h2>
        <p className="text-sm text-muted-foreground">
          Choose which operational updates to receive by email.
        </p>
        <NotificationPreferenceForm preferences={preferences} />
      </section>
      <section className="space-y-4 rounded-lg border bg-card p-6">
        <h2 className="text-lg font-semibold">Change password</h2>
        <p className="text-sm text-muted-foreground">
          Changing your password signs you out on every device.
        </p>
        <IdentityForm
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
      </section>
    </div>
  );
}
