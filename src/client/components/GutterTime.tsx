import { clockParts } from '../../shared/time.ts';

/** A time label for narrow gutters: in 12-hour format the "a. m." / "p. m." goes on a small second line. */
export function GutterTime({ min }: { min: number }) {
  const [t, suffix] = clockParts(min);
  return (
    <>
      {t}
      {suffix && <small className="ampm">{suffix}</small>}
    </>
  );
}
