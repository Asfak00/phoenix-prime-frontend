import { fieldSchema, type FormDef, type Kind, type Plan } from "./types";
/** What the forms look like before anybody has changed them in the dashboard. After the first save the dashboard's version counts. */
const field = (f: { id: string; type: string; label: string; [k: string]: unknown }) => fieldSchema.parse(f);
const person = [field({ id: "name", type: "text", label: "Full name", required: true, wide: true, minLength: 2, maxLength: 120, needText: "Please tell us your name" }), field({ id: "phone", type: "phone", label: "Phone number we should call", required: true, needText: "Please leave a phone number so we can call you" }), field({ id: "email", type: "email", label: "Email", required: true })];
const agree = field({ id: "agree", type: "agree", label: "Phoenix Prime HCS may call and email me about this request.", required: true, wide: true });
const call = { on: true, booking: "must" as const, callTitle: "1. Pick a time for your call", fieldsTitle: "2. Tell us about you", button: "Book my call", thanksTitle: "Your call is booked", closedText: "This form is closed at the moment. Please write to us by email." };

export const FORMS: Record<Kind, FormDef> = {
  nurse: {
    ...call, link: "Join as Nurse", title: "Join as a Nurse", text: "Book a call with us. We will talk about your experience, the hours you want and the people you would care for.", callText: "Choose a day and a time that suit you. We will call you.",
    privacy: "We use your answers only to talk with you about working with us.", thanksText: "Please keep your phone near you at that time.",
    fields: [...person,
      field({ id: "zip", type: "text", label: "ZIP code", required: true, format: "zip" }),
      field({ id: "licence", type: "select", label: "Your licence or certificate", required: true, options: ["Registered Nurse (RN)", "Licensed Practical Nurse (LPN)", "Certified Home Health Aide (CHHA)", "Certified Nursing Assistant (CNA)", "Other", "None yet"] }),
      field({ id: "licence_other", type: "text", label: "Which licence or certificate?", required: true, showIf: { field: "licence", is: "Other" } }),
      field({ id: "years", type: "number", label: "Years of experience", required: true, min: 0, max: 60 }),
      field({ id: "experience", type: "checks", label: "What have you worked with?", wide: true, options: ["Dementia or Alzheimer’s", "Developmental disabilities", "Personal care", "Medication reminders", "Meals and housekeeping"] }),
      field({ id: "hours", type: "checks", label: "When can you work?", required: true, wide: true, options: ["Weekday days", "Evenings", "Nights", "Weekends", "Live-in"] }),
      field({ id: "more", type: "long", label: "Anything else we should know?", wide: true, maxLength: 2000 }), agree],
  },
  patient: {
    ...call, link: "Join as Patient", title: "Join as a Patient", text: "Book a call with us. We will listen to what you or your loved one needs and explain how care at home can look.", callText: "Choose a day and a time that suit you. We will call you.",
    privacy: "Please keep medical details out of this form. We can talk about them safely on the call.", thanksText: "Please keep your phone near you at that time.",
    fields: [field({ id: "who", type: "radio", label: "Who needs care?", required: true, wide: true, options: ["Me", "My parent", "My partner", "My child", "Someone else"] }), ...person,
      field({ id: "zip", type: "text", label: "ZIP code where care is needed", required: true, format: "zip" }),
      field({ id: "start", type: "select", label: "When should care start?", required: true, options: ["As soon as possible", "Within a month", "Later", "I only want to ask some questions"] }),
      field({ id: "help", type: "checks", label: "What kind of help are you looking for?", wide: true, options: ["Personal care", "Meals", "Medication reminders", "Housekeeping", "Independent living skills", "Going out and appointments", "Companionship", "Dementia and Alzheimer’s care"] }),
      field({ id: "more", type: "long", label: "Anything you want to ask on the call?", wide: true, maxLength: 2000 }), agree],
  },
};
/** Monday to Friday, 9 to 5. The office has to set its real hours in the dashboard. */
export const PLAN: Plan = { zone: "America/New_York", length: 30, notice: 12, ahead: 21, week: [[], ...Array.from({ length: 5 }, () => [{ from: "09:00", to: "17:00" }]), []], off: [] };
