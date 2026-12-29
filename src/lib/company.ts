/** Who runs Launchevo: shown on the contact and policy pages and in the site's structured data. One place to change it. */
export const COMPANY = {
  name: "KSoft Solution",
  street: "T16, Software Technology Parks of India, Chikhalthana MIDC, Opp. Garware Stadium",
  city: "Chhatrapati Sambhaji Nagar",
  state: "Maharashtra",
  postcode: "431005",
  country: "India",
  phone: "+91 976 541 2319",
  hours: "Monday to Friday, 9:00 AM to 6:00 PM IST",
} as const;

export const COMPANY_ADDRESS = `${COMPANY.street}, ${COMPANY.city} ${COMPANY.postcode}, ${COMPANY.state}, ${COMPANY.country}`;
export const COMPANY_TEL = `tel:${COMPANY.phone.replace(/\s/g, "")}`;

/** The inbox is configured per deployment (SUPPORT_EMAIL, also the reply-to of our emails). */
export const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL?.trim() || "";
