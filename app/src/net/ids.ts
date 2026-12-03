// Ids e códigos aleatórios curtos (sem letras que confundem, como l, o, 0, 1)
export const rid = (n: number): string => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('')
export const newCode = (): string => rid(6)
