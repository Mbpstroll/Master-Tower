// id de arquivo no estado: asset da página do Claude ou blob: URL no modo local
export const isAssetId = (s: unknown): s is string => typeof s === 'string' && (/^[A-Za-z0-9]{16,64}$/.test(s) || s.startsWith('blob:'))
