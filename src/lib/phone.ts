/** A phone number as a tel:/sms: target: digits and a leading +, nothing else. */
export const telTarget = (phone: string) => phone.trim().replace(/(?!^\+)[^\d]/g, '')
