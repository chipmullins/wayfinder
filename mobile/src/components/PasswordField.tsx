import type { TextInputProps } from "react-native";
import { Field } from "./ui";

export const MIN_PASSWORD = 10;

/** Tells the phone which kind of password it is, so it can fill in a saved one or suggest a new one. */
export const PasswordField = ({ fresh, ...props }: TextInputProps & { label: string; fresh?: boolean }) => (
  <Field
    secureTextEntry
    autoCapitalize="none"
    autoCorrect={false}
    maxLength={200}
    autoComplete={fresh ? "new-password" : "current-password"}
    textContentType={fresh ? "newPassword" : "password"}
    hint={fresh ? "At least 10 characters. Don't reuse your Guild Wars 2 password." : undefined}
    {...props}
  />
);
