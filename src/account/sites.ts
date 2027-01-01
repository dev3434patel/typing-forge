/** The Sparow products: the server's name for the site, the name on the logo, the address. */
export const SITES: readonly [id: string, name: string, address: string][] = [
  ['typing', 'SparowTyping', 'https://sparowtyping.com'], ['hindi', 'SparowHindi', 'https://sparowhindi.com'], ['guru', 'SparowGuru', 'https://guru.sparowhindi.com'],
  ['grammar', 'SparowGrammar', 'https://sparowgrammar.com'], ['converter', 'SparowConverter', 'https://sparowconverter.com'], ['invoice', 'SparowInvoice', 'https://sparowinvoice.com'],
  ['payslip', 'SparowPayslip', 'https://sparowpayslip.com'], ['hr', 'SparowHR', 'https://sparowhr.com'], ['time', 'SparowTime', 'https://sparowtime.com'],
  ['calculator', 'SparowCalculator', 'https://sparowcalculator.com'], ['qr', 'SparowQR', 'https://sparowqr.com'], ['link', 'SparowLink', 'https://sparowlink.com'],
  ['visitingcard', 'SparowVisitingCard', 'https://sparowvisitingcard.com'], ['invite', 'SparowInvite', 'https://sparowinvite.com'], ['biodata', 'SparowBiodata', 'https://sparowbiodata.com'],
  ['esign', 'SparowESign', 'https://sparowesign.com'], ['desk', 'SparowDesk', 'https://desk.sparowtech.com'],
]
export const siteName = (id: string) => SITES.find((s) => s[0] === id)?.[1] ?? id
