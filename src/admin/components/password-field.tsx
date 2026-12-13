import { FormGroup, FormMessage, Input, Label } from '@adminjs/design-system';
import type { BasePropertyProps } from 'adminjs';
import React from 'react';

/** Only on the "new user" form; existing passwords are changed with "Reset password". */
export default function PasswordField({ property, record, onChange }: BasePropertyProps) {
  if (record?.id) {
    return null;
  }

  const error = record?.errors?.[property.path];

  return (
    <FormGroup error={Boolean(error)}>
      <Label>Password</Label>
      <Input
        type="password"
        autoComplete="new-password"
        value={record?.params?.[property.path] ?? ''}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
          onChange?.(property.path, event.target.value)
        }
      />
      <FormMessage>{error?.message ?? property.description}</FormMessage>
    </FormGroup>
  );
}
