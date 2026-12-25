export function StrokeMark({
  className = "h-6 w-6",
  title = "Stroke",
}: {
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M12 41.5L23.5 19.5C24.7 17.2 27.6 16.5 29.8 17.8C31.7 18.9 32.3 21.3 31.2 23.2L19.7 45.2C18.5 47.5 15.6 48.2 13.4 46.9C11.5 45.8 10.9 43.4 12 41.5Z"
        fill="currentColor"
      />
      <path
        d="M23.5 46.0L38.2 16.8C39.3 14.5 42.1 13.6 44.4 14.8C46.5 15.9 47.3 18.5 46.2 20.6L31.5 49.8C30.4 52.1 27.6 53.0 25.3 51.8C23.2 50.7 22.4 48.1 23.5 46.0Z"
        fill="currentColor"
      />
      <path
        d="M39.2 44.8L48.6 26.2C49.6 24.2 52.0 23.4 54.0 24.4C55.9 25.4 56.6 27.7 55.6 29.6L46.2 48.2C45.2 50.2 42.8 51.0 40.8 50.0C38.9 49.0 38.2 46.7 39.2 44.8Z"
        fill="currentColor"
        fillOpacity="0.68"
      />
    </svg>
  );
}

export default function StrokeLogo({
  size = "md",
  showWordmark = true,
}: {
  size?: "xs" | "sm" | "md" | "lg";
  showWordmark?: boolean;
}) {
  const iconCls =
    size === "xs"
      ? "h-4 w-4"
      : size === "sm"
        ? "h-5 w-5"
        : size === "lg"
          ? "h-8 w-8"
          : "h-6 w-6";
  const textCls =
    size === "xs"
      ? "text-sm"
      : size === "sm"
        ? "text-[15px]"
        : size === "lg"
          ? "text-xl"
          : "text-[17px]";

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none">
      <span className="inline-flex items-center justify-center text-zinc-950 dark:text-white" aria-hidden="true">
        <StrokeMark className={iconCls} />
      </span>
      {showWordmark && (
        <span className={`font-display ${textCls} font-bold tracking-tight text-zinc-950 dark:text-white`}>
          Stroke
        </span>
      )}
    </span>
  );
}
