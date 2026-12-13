import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ComponentLoader } from 'adminjs';

const directory = path.join(path.dirname(fileURLToPath(import.meta.url)), 'components');

export function createComponents() {
  const loader = new ComponentLoader();
  const add = (name: string, file: string) => loader.add(name, path.join(directory, file));

  return {
    loader,
    Dashboard: add('Dashboard', 'dashboard'),
    ConfirmAction: add('ConfirmAction', 'confirm-action'),
    RegisterAction: add('RegisterAction', 'register-action'),
    ResetPassword: add('ResetPassword', 'reset-password'),
    PasswordField: add('PasswordField', 'password-field'),
    BannerField: add('BannerField', 'banner-field'),
    SessionsEditor: add('SessionsEditor', 'sessions-editor'),
    RelatedRegistrations: add('RelatedRegistrations', 'related-registrations'),
    AssistantPanel: add('AssistantPanel', 'assistant-panel'),
    StatusBadge: add('StatusBadge', 'status-badge'),
    ReferenceEdit: add('ReferenceEdit', 'reference-edit'),
    ReferenceFilter: add('ReferenceFilter', 'reference-filter'),
  };
}

export type Components = ReturnType<typeof createComponents>;
