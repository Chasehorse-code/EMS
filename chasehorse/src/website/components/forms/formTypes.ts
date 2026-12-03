import type { EnquiryFormType } from '../../lib/enquiries';

/** `choice`: pick one option from buttons (instead of a dropdown). `count`: a whole number with − / + buttons. */
export type FieldType = 'text' | 'tel' | 'number' | 'date' | 'datetime' | 'select' | 'choice' | 'count' | 'textarea' | 'yesno' | 'multiselect' | 'vehicle';

/** Separator used to store a multiselect field's choices in its string value. */
export const MULTI_SEP = ', ';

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
  /** Hide the value (e.g. a GST number) once the visitor leaves the field; it shows again while editing. */
  masked?: boolean;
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
  /** Submit buttons. Empty = the WhatsApp button is the only call to action. */
  actions: FormAction[];
  /**
   * Two-step form: the first step's button (`buttonLabel`) checks the fields above and opens
   * these follow-up questions, which end in the "Chat on WhatsApp" button.
   */
  followUp?: { buttonLabel: string; fields: FieldDef[] };
  /** Always verify the e-mail with a one-time code, even while FORMS_TEST_MODE is on. */
  verifyEmail?: boolean;
  /** Optional "Chat on WhatsApp" button that opens a pre-filled chat with what the visitor typed. */
  whatsapp?: boolean;
}

export type FormValues = Record<string, string>;
