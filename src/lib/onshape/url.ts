export type OnshapeTarget = {
  documentId: string;
  workspaceId: string;
  elementId: string;
};

const ID = "[0-9a-f]{24}";
const URL_RE = new RegExp(`/documents/(${ID})/w/(${ID})/e/(${ID})`, "i");

/**
 * Onshape assembly sekmesinin adres çubuğundaki URL'yi çözer, örn.
 * https://cad.onshape.com/documents/<did>/w/<wid>/e/<eid>
 * Versiyon (/v/) veya mikro versiyon (/m/) bağlantıları kabul edilmez,
 * çünkü canlı görüntü için çalışma alanı (workspace) gerekir.
 */
export function parseOnshapeUrl(input: string): OnshapeTarget | null {
  const m = input.trim().match(URL_RE);
  if (!m) return null;
  return {
    documentId: m[1].toLowerCase(),
    workspaceId: m[2].toLowerCase(),
    elementId: m[3].toLowerCase(),
  };
}
