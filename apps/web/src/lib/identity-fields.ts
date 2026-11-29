export type Field = {
  options?: { value: string; label: string }[];
  name: string;
  label: string;
  type?: "email" | "password";
  autoComplete?: string;
  placeholder?: string;
  value?: string;
  minimum?: number;
  maximum?: number;
};

export const emailField: Field = {
  name: "email",
  label: "Email",
  type: "email",
  autoComplete: "email",
};

export const nameField: Field = {
  name: "name",
  label: "Name",
  autoComplete: "name",
  maximum: 120,
};

export const passwordField: Field = {
  name: "password",
  label: "Password",
  type: "password",
  autoComplete: "new-password",
  minimum: 12,
  maximum: 128,
};

export const confirmationField: Field = {
  ...passwordField,
  name: "confirm_password",
  label: "Confirm password",
};
