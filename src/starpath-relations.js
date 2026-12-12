export const relationLabels = {
  comparison: "모양이 닮은 한자",
  form: "다른 글자꼴",
  overlap: "겹쳐 보이는 조각",
};
export const sideRelations = new Set(Object.keys(relationLabels));

export function starMapRelations({ c, up, downInfo, upInfo }) {
  const pieces = c.filter(glyph => !sideRelations.has(downInfo[glyph]?.[0]));
  const containing = up.filter(glyph => !sideRelations.has(upInfo[glyph]?.[0]));
  const adjacent = Object.fromEntries([...sideRelations].map(kind => [kind, []]));
  for (const [glyph, [kind]] of Object.entries({ ...downInfo, ...upInfo })) {
    if (sideRelations.has(kind)) adjacent[kind].push(glyph);
  }
  return { pieces, containing, adjacent };
}
