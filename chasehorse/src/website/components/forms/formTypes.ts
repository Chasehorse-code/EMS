import type { EnquiryFormType } from '../../lib/enquiries';

export type FieldType = 'text' | 'tel' | 'number' | 'date' | 'datetime' | 'select' | 'textarea' | 'yesno';

/** Where a field's value goes in the enquiry payload; everything else is stored under `details`. */
export type FieldRole = 'name' | 'phone' | 'company' | 'city' | 'message';

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: string[];
  placeholder?: string;
  /** Take the full row on wide screens. */
  wide?: boolean;
  role?: FieldRole;
}

/** A submit button. Its label is recorded with the enquiry as "Requested action". */
export interface FormAction {
  label: string;
  primary?: boolean;
}

export interface FormDef {
  id: string;
  formType: EnquiryFormType;
  title: string;
  /** Fields shown before the verified e-mail (every form needs one for the confirmation copy). */
  fields: FieldDef[];
  /** Position of the e-mail field in the grid: after this field key (default: after the phone field). */
  emailAfter?: string;
  emailLabel?: string;
  actions: FormAction[];
  /** Optional "Chat on WhatsApp" button that opens a pre-filled chat with what the visitor typed. */
  whatsapp?: boolean;
}

export type FormValues = Record<string, string>;
