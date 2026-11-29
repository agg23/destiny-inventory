import { Glyph, STROKE } from "./Glyph.tsx";

export const TrashGlyph = () => (
  <Glyph>
    <path d="M4 6.5h16" {...STROKE} />
    <path d="M9.5 6.5v-2h5v2" {...STROKE} />
    <path d="M6 6.5 7 19.5h10l1-13" {...STROKE} />
    <path d="M10 10.5v5.5M14 10.5v5.5" {...STROKE} />
  </Glyph>
);
