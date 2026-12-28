/** "hidden" is for test orders and other people who are not customers. */
export type Choice = "yes" | "no" | "hidden";

export type Group = "buyer" | "checkout" | "enquiry";

export interface Customer {
  /** The phone or email that a WhatsApp choice is saved under. */
  id: string;
  group: Group;
  name: string;
  /** 12 digits starting with 91 when it is an Indian mobile number. */
  phone: string | null;
  canWhatsApp: boolean;
  email: string | null;
  city: string;
  state: string;
  products: string[];
  orders: number;
  spent: number;
  /** Last order, or the last time they left their details. */
  lastSeen: string;
  message: string | null;
  choice: Choice | null;
  choiceSource: "checkout" | "owner" | null;
}
