// Referência a um arquivo no estado da mesa: { id, enc } (tipo AssetRef em table/types.ts).
// id é um asset da página do Claude (ou uma blob: URL no modo local); enc diz como foi guardado.
// Quando os assets vierem da pasta do mestre, só este arquivo e a "fonte" mudam.

export const isAssetId = (s: unknown): s is string => typeof s === 'string' && (/^[A-Za-z0-9]{16,64}$/.test(s) || s.startsWith('blob:'))
export const srcUrl = (id: string | null | undefined): string | null => (!id ? null : id.startsWith('blob:') ? id : '/_blob/' + id)
