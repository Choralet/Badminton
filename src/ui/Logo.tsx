/** The app logo: public/favicon.svg, generated with every other icon by scripts/make-icons.mjs. */
export function Logo({ size = 36 }: { size?: number }) {
  return <img className="logo" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={size} height={size} />;
}
