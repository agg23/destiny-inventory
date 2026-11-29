import { Glyph, STROKE } from "./Glyph.tsx";

export const SecretGlyph = (props: { class?: string }) => (
  <Glyph class={props.class}>
    <circle cx="12" cy="12" r="9" {...STROKE} />
    <path
      d="M9.5 9.5 A 2.5 2.5 0 1 1 13.2 11.7 C 12.5 12.1 12 12.7 12 13.5 V 14"
      stroke-linecap="round"
      {...STROKE}
    />
    <circle cx="12" cy="17" r="1.1" fill="currentColor" />
  </Glyph>
);
